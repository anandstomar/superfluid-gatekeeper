const express = require('express');
const bodyParser = require('body-parser');
const fs = require('fs');
const { exec } = require("child_process");
const app = express();
const cors = require('cors');

// --- CONFIGURATION ---
const CONFIG_FILE = 'config.json';
const SUBGRAPH_URL = "https://subgraph-endpoints.superfluid.dev/eth-sepolia/protocol-v1";

// Load Config
let config = JSON.parse(fs.readFileSync(CONFIG_FILE));
let currentFlowRate = 0;

app.use(cors());
app.use(bodyParser.json());
app.use(express.static('public')); // Serve the HTML file

// --- API ENDPOINTS ---

// 1. Get Status for UI
app.get('/api/status', (req, res) => {
    res.json({
        flowRate: currentFlowRate,
        firewall: currentFlowRate > 0 ? "OPEN 🟢" : "CLOSED 🔒",
        mac: config.USER_MAC
    });
});

// 2. Get Config for UI
app.get('/api/config', (req, res) => {
    res.json(config);
});

// 3. Save Config from UI (Now with Auto-Kick!)
    app.post('/api/config', (req, res) => {
        const newConfig = req.body;
        
        // Check if MAC address changed
        if (config.USER_MAC && newConfig.USER_MAC && config.USER_MAC !== newConfig.USER_MAC) {
            console.log(`\n🚫 Kicking out old user: ${config.USER_MAC}`);
            blockInternet(config.USER_MAC); // Immediately block the old MAC
        }

        // Keep the token address if not sent
        if (!newConfig.TOKEN_ADDRESS) newConfig.TOKEN_ADDRESS = config.TOKEN_ADDRESS;
        
        fs.writeFileSync(CONFIG_FILE, JSON.stringify(newConfig, null, 2));
        config = newConfig; // Update memory
        console.log(`\n⚙️ Configuration Updated: New Target is ${config.USER_MAC}`);
        res.json({ success: true });
    });
// --- GATEKEEPER LOGIC ---

async function checkStream() {
    const query = `
    {
      streams(where: {
        sender: "${config.USER_WALLET.toLowerCase()}",
        receiver: "${config.PI_WALLET.toLowerCase()}",
        token: "${config.TOKEN_ADDRESS.toLowerCase()}",
        currentFlowRate_gt: "0"
      }) {
        currentFlowRate
      }
    }
    `;
    const jsonQuery = JSON.stringify({ query: query.replace(/\s+/g, ' ') });
    const cmd = `curl -4 -s -X POST -H "Content-Type: application/json" -d '${jsonQuery}' ${SUBGRAPH_URL}`;

    return new Promise((resolve) => {
        exec(cmd, (error, stdout) => {
            if (error) { resolve(0); return; }
            try {
                const result = JSON.parse(stdout);
                if (result.data && result.data.streams.length > 0) {
                    resolve(Number(result.data.streams[0].currentFlowRate));
                } else {
                    resolve(0);
                }
            } catch { resolve(0); }
        });
    });
}

// Main Loop
setInterval(async () => {
    try {
        const flowRate = await checkStream();
        currentFlowRate = flowRate;

        if (flowRate > 0) {
            process.stdout.write(`\r✅ ACTIVE | Rate: ${flowRate} | MAC: ${config.USER_MAC}   `);
            allowInternet(config.USER_MAC);
        } else {
            process.stdout.write(`\r❌ STOPPED | Rate: 0 | MAC: ${config.USER_MAC}         `);
            blockInternet(config.USER_MAC);
        }
    } catch (e) {
        console.log("Error checking stream:", e.message);
    }
}, 5000);

// Firewall Functions
function allowInternet(mac) {
    exec(`sudo iptables -C FORWARD -m mac --mac-source ${mac} -j ACCEPT`, (err) => {
        if (err) {
            exec(`sudo iptables -I FORWARD 1 -m mac --mac-source ${mac} -j ACCEPT`);
            exec(`sudo iptables -I FORWARD 1 -m state --state ESTABLISHED,RELATED -j ACCEPT`);
        }
    });
}

function blockInternet(mac) {
    exec(`sudo iptables -C FORWARD -m mac --mac-source ${mac} -j ACCEPT`, (err) => {
        if (!err) {
            exec(`sudo iptables -D FORWARD -m mac --mac-source ${mac} -j ACCEPT`);
        }
    });
}

// Start Web Server
app.listen(3000, () => {
    console.log("\n🌍 Admin Dashboard running at: http://10.42.0.1:3000");
});
