"use client";

import { useState, useCallback } from "react";
import { useAccount } from "wagmi";
import { getWalletClient } from "wagmi/actions";
import { createConfig, http } from "@wagmi/core";
import { base } from "@wagmi/core/chains";
import { createClient } from "viem";
import { wrapFetchWithPayment } from "x402-fetch";
import {
  ConnectWallet,
  Wallet,
  WalletDropdown,
  WalletDropdownDisconnect,
} from "@coinbase/onchainkit/wallet";
import { Avatar, Name } from "@coinbase/onchainkit/identity";
import logoImage from "./assets/beacon402.png";

export default function Home() {
  const { address, isConnected, connector, chainId } = useAccount();
  const [response, setResponse] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  
  // Transmit form state
  const [coinName, setCoinName] = useState("");
  const [coinSymbol, setCoinSymbol] = useState("");
  const [coinDescription, setCoinDescription] = useState("");

  const config = createConfig({
    chains: [base],
    client({ chain }) {
      return createClient({ chain, transport: http() });
    },
  });

  const handleTransmit = useCallback(
    async () => {
      if (!isConnected) {
        setError("Please connect your wallet first");
        return;
      }

      if (!coinName || !coinSymbol || !coinDescription) {
        setError("Please fill in all fields (name, symbol, description)");
        return;
      }

      setIsLoading(true);
      setError("");
      setResponse(null);

      try {
        const walletClient = await getWalletClient(config, {
          account: address,
          chainId: chainId,
          connector: connector,
        });

        if (!walletClient) {
          setError("Wallet client not available");
          setIsLoading(false);
          return;
        }

        // Set maxValue to support payments in USDC base units (USDC has 6 decimals)
        const transmitPriceInUsdc = parseFloat(process.env.NEXT_PUBLIC_PRICE_USDC || "0.01");
        const maxValueInBaseUnits = BigInt(Math.ceil(transmitPriceInUsdc * 10 ** 6)*2); // Convert USDC to base units
        const fetchWithPayment = wrapFetchWithPayment(
          fetch,
          walletClient as unknown as Parameters<typeof wrapFetchWithPayment>[1],
          maxValueInBaseUnits
        );

        console.log("Calling transmit API with payment...");

        const apiResponse = await fetchWithPayment("/api/transmit", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: coinName,
            symbol: coinSymbol,
            description: coinDescription,
          }),
        });

        console.log("API response status:", apiResponse.status);

        if (!apiResponse.ok) {
          const errorText = await apiResponse.text();
          console.error("API error response:", errorText);

          if (apiResponse.status === 402) {
            throw new Error(`Payment Required (402): ${errorText}`);
          } else {
            throw new Error(`HTTP error! status: ${apiResponse.status}, message: ${errorText}`);
          }
        }

        const data = await apiResponse.json();
        console.log("API response data:", data);
        setResponse(data);
        
        // Clear form on success
        if (data.success) {
          setCoinName("");
          setCoinSymbol("");
          setCoinDescription("");
        }
      } catch (err) {
        console.error("Error calling transmit API:", err);
        setError(
          err instanceof Error ? err.message : "Unknown error occurred"
        );
      } finally {
        setIsLoading(false);
      }
    },
    [isConnected, address, chainId, connector, config, coinName, coinSymbol, coinDescription]
  );

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-gray-100 text-gray-900">
      <div className="max-w-4xl mx-auto px-4 py-12">
        {/* Header */}
        <div className="mb-8 text-center">
          <h1 className="text-4xl font-bold mb-2 text-gray-900 font-mono">Beacon402</h1>
          <p className="text-lg text-gray-600 font-mono">Create Zora content coins through x402 payment protocol</p>
        </div>

        {/* Wallet Connection */}
        <div className="mb-6">
          <Wallet className="w-full">
            <ConnectWallet className="w-full py-3">
              <Avatar className="h-5 w-5 opacity-80" />
              <Name className="opacity-80 text-sm" />
            </ConnectWallet>
            <WalletDropdown>
              <WalletDropdownDisconnect className="opacity-80" />
            </WalletDropdown>
          </Wallet>
        </div>

        {/* Error Display */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
            <h3 className="text-red-800 font-semibold mb-2 font-mono">Error</h3>
            <p className="text-red-600 text-sm font-mono">{error}</p>
          </div>
        )}

        {/* Logo Display */}
        <div className="flex justify-center mb-6">
          <img 
            src={logoImage.src} 
            alt="Beacon402 Logo" 
            className="rounded-lg shadow-md max-w-xs w-full"
          />
        </div>

        {/* Transmit Section */}
        <div className="bg-white rounded-lg shadow-md p-6 mb-6">
          <h2 className="text-xl font-semibold mb-4 text-gray-900 font-mono">Create Zora Coin</h2>
          
          <p className="text-sm text-gray-600 mb-6 font-mono">
            Create a Zora content coin with custom name, symbol, and description. Payment of ${process.env.NEXT_PUBLIC_PRICE_USDC || "0.01"} USDC will be processed via x402 protocol.
          </p>
          
          {/* Form Inputs */}
          <div className="space-y-4 mb-4">
            <div>
              <label htmlFor="coinName" className="block text-sm font-medium text-gray-700 font-mono mb-1">
                Coin Name
              </label>
              <input
                id="coinName"
                type="text"
                value={coinName}
                onChange={(e) => setCoinName(e.target.value)}
                placeholder="e.g., My Awesome Coin"
                disabled={isLoading}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
              />
            </div>
            
            <div>
              <label htmlFor="coinSymbol" className="block text-sm font-medium text-gray-700 font-mono mb-1">
                Symbol
              </label>
              <input
                id="coinSymbol"
                type="text"
                value={coinSymbol}
                onChange={(e) => setCoinSymbol(e.target.value.toUpperCase())}
                placeholder="e.g., MAC"
                disabled={isLoading}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100 disabled:cursor-not-allowed uppercase"
                maxLength={10}
              />
            </div>
            
            <div>
              <label htmlFor="coinDescription" className="block text-sm font-medium text-gray-700 font-mono mb-1">
                Description
              </label>
              <textarea
                id="coinDescription"
                value={coinDescription}
                onChange={(e) => setCoinDescription(e.target.value)}
                placeholder="Describe your coin..."
                disabled={isLoading}
                rows={3}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100 disabled:cursor-not-allowed resize-none"
              />
            </div>
          </div>
          
          {/* Transmit Button */}
          <button
            onClick={handleTransmit}
            disabled={!isConnected || isLoading || !coinName || !coinSymbol || !coinDescription}
            className={`w-full py-3 px-4 rounded-lg font-mono font-medium transition-colors ${
              !isConnected || isLoading || !coinName || !coinSymbol || !coinDescription
                ? "bg-gray-300 text-gray-500 cursor-not-allowed"
                : "bg-green-600 text-white hover:bg-green-700"
            }`}
          >
            {isLoading ? "Creating Coin..." : "Create Coin"}
          </button>
          
          {!isConnected && (
            <p className="mt-2 text-sm text-yellow-600 font-mono text-center">
              Please connect your wallet
            </p>
          )}
        </div>

        {/* Response Display */}
        {response && (
          <div className="bg-white rounded-lg shadow-md p-6 mb-6">
            <h2 className="text-xl font-semibold mb-4 text-gray-900 font-mono">
              {response.success ? "✅ Coin Created Successfully!" : "❌ Coin Creation Failed"}
            </h2>
            
            {response.success ? (
              <div className="space-y-4">
                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <p className="text-sm text-gray-700 font-mono mb-2">
                    <strong>Coin Name:</strong> {response.name}
                  </p>
                  <p className="text-sm text-gray-700 font-mono mb-2">
                    <strong>Symbol:</strong> {response.symbol}
                  </p>
                  <p className="text-sm text-gray-700 font-mono mb-2">
                    <strong>Description:</strong> {response.description}
                  </p>
                  <p className="text-sm text-gray-700 font-mono mb-2">
                    <strong>Coin Address:</strong>
                    <span className="block text-xs mt-1 break-all">{response.coinAddress}</span>
                  </p>
                  {response.poolAddress && (
                    <p className="text-sm text-gray-700 font-mono mb-2">
                      <strong>Pool Address:</strong>
                      <span className="block text-xs mt-1 break-all">{response.poolAddress}</span>
                    </p>
                  )}
                  {response.buyerAddress && (
                    <p className="text-sm text-gray-700 font-mono mb-2">
                      <strong>Buyer Address:</strong>
                      <span className="block text-xs mt-1 break-all">{response.buyerAddress}</span>
                    </p>
                  )}
                  {response.transactionHash && (
                    <p className="text-sm text-gray-700 font-mono mb-2">
                      <strong>Transaction:</strong>
                      <a 
                        href={response.explorerUrl || `https://basescan.org/tx/${response.transactionHash}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block text-xs mt-1 text-blue-600 hover:text-blue-800 break-all"
                      >
                        {response.transactionHash}
                      </a>
                    </p>
                  )}
                  {response.zoraUrl && (
                    <p className="text-sm text-gray-700 font-mono">
                      <strong>View on Zora:</strong>
                      <a 
                        href={response.zoraUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block text-xs mt-1 text-blue-600 hover:text-blue-800 break-all"
                      >
                        {response.zoraUrl}
                      </a>
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <p className="text-sm text-red-700 font-mono">
                  {response.error || "An unknown error occurred"}
                </p>
                {response.note && (
                  <p className="text-xs text-red-600 font-mono mt-2">
                    {response.note}
                  </p>
                )}
              </div>
            )}

            {/* Full Response JSON */}
            <details className="mt-6">
              <summary className="cursor-pointer text-gray-700 font-mono text-sm hover:text-gray-900">
                View Full Response
              </summary>
              <pre className="mt-3 bg-gray-50 p-4 rounded-lg overflow-x-auto text-xs font-mono text-gray-800">
                {JSON.stringify(response, null, 2)}
              </pre>
            </details>
          </div>
        )}

      </div>
    </div>
  );
}
