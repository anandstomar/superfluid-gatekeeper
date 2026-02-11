
const { exec } = require("child_process");

// --- 🔧 CONFIGURATION ---
const SUBGRAPH_URL = "https://subgraph-endpoints.superfluid.dev/eth-sepolia/protocol-v1";

// ADDRESSES (ETHx on Sepolia)
const TOKEN_ADDRESS = "0x30a6933ca9230361972e413a15dc8114c952414e"; 
const USER_WALLET = "0xC5467130B6839Cc944315690FFBb076Ae13eA570"; 
const PI_WALLET = "0x1737f839e1Ea79C3DfA891B24B6669b87985A247"; 
const USER_MAC = "c6:c4:c3:04:c7:17"; //"3c:b0:ed:0c:46:28" 

async function main() {
    console.log("👮 Gatekeeper Active (Smart Search Mode).");
    console.log(`   > Watching: ${USER_WALLET.substring(0,6)}... -> ${PI_WALLET.substring(0,6)}...`);

    setInterval(async () => {
        try {
            const flowRate = await checkStreamSmart();

            if (flowRate > 0) {
                // Convert flowRate (Wei/sec) to human readable for display
                const niceRate = (flowRate / 1e18).toFixed(12);
                process.stdout.write(`\r✅ Stream ACTIVE! Rate: ${niceRate} ETHx/sec | Status: OPENING   `);
                allowInternet(USER_MAC);
            } else {
                process.stdout.write(`\r❌ Stream STOPPED. Rate: 0                 | Status: BLOCKING  `);
                blockInternet(USER_MAC);
            }
        } catch (error) {
            process.stdout.write(`\r⚠️ Check Error: ${error.message.substring(0, 20)}...          `);
        }
    }, 5000); 
}

function checkStreamSmart() {
    return new Promise((resolve, reject) => {
        // SMART QUERY: Find ANY stream matching these two people
        const query = `
        {
          streams(where: {
            sender: "${USER_WALLET.toLowerCase()}",
            receiver: "${PI_WALLET.toLowerCase()}",
            token: "${TOKEN_ADDRESS.toLowerCase()}",
            currentFlowRate_gt: "0"
          }) {
            currentFlowRate
          }
        }
        `;

        // Clean up the query string for CURL (remove newlines)
        const jsonQuery = JSON.stringify({ query: query.replace(/\s+/g, ' ') });

        // Run CURL
        const cmd = `curl -4 -s -X POST -H "Content-Type: application/json" -d '${jsonQuery}' ${SUBGRAPH_URL}`;

        exec(cmd, (error, stdout, stderr) => {
            if (error) { reject(new Error("Curl failed")); return; }
            try {
                const result = JSON.parse(stdout);
                
                // Check if we found ANY stream in the list
                if (result.data && result.data.streams && result.data.streams.length > 0) {
                    resolve(Number(result.data.streams[0].currentFlowRate));
                } else {
                    resolve(0);
                }
            } catch (e) {
                reject(new Error("Invalid JSON"));
            }
        });
    });
}

// --- FIREWALL FUNCTIONS ---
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

main();
