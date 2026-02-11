const { ethers } = require("ethers");

// We will test with ANKR (Reliable)
const RPC_URL = "https://sepolia.drpc.org";

async function main() {
    try {
        console.log("1. Connecting to:", RPC_URL);
        const provider = new ethers.providers.JsonRpcProvider(RPC_URL);

        console.log("2. Asking for Network ID...");
        const network = await provider.getNetwork();
        console.log("   ✅ Connected to Chain ID:", network.chainId);

        if (network.chainId === 11155111) {
            console.log("   🚀 SUCCESS: This is Sepolia!");
        } else {
            console.log("   ⚠️ WARNING: This is NOT Sepolia.");
        }

    } catch (error) {
        console.error("   ❌ CONNECTION FAILED:", error.message);
    }
}

main();
