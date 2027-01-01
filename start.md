# Get Started with Quanthreum Studio

> Launch a Quanthreum node locally via Quanthreum Studio on Windows, macOS, or Linux for Mainnet validator onboarding on December 20, 2026 and Pre-Mainnet Launch on January 2, 2027.

- **Canonical URL**: https://quanthreum.com/start

## Desktop Launch Commands

- **Windows Studio**: `.\Quanthreum-Studio.exe --datadir .\quanthreum-data`
- **macOS Studio**: `open /Applications/Quanthreum-Studio.app`
- **Linux Studio**: `./quanthreum-studio --datadir ./quanthreum-data`

## Cold Safe Custody & Node Requirements

Vault keys and transaction signing run locally inside Quanthreum Studio using OS-backed vault encryption with zero web-wallet exposure. Cold Safe Vault balances remain isolated offline while hot node keys attest to parallel peer-verified blocks at a `3.0 s` block cadence.

| Parameter | Specification |
|---|---|
| Minimum Bond | `10,000 Quanthreum` |
| Daily Reward Ceiling | Up to `130.00 Quanthreum/day` (`+0.004514` per block) |
| Storage Architecture | Append-only indexed ledger (`O(1)` writes & catch-up sync) |
| Recommended Hardware | `4` AVX2/Neon CPU cores, `8 GB` RAM, `1.7 TB` NVMe SSD (5-year runtime) |
| Network Port & Path | Encrypted peer mesh on port `8545`, default datadir `~/.quanthreum/` |

## Setup Sequence

1. Launch **Quanthreum Studio** on Windows, macOS, or Linux.
2. Initialize an isolated **Cold Safe Vault** offline inside Studio so principal holdings stay separated from active node signing.
3. Connect to global peers via encrypted gossip discovery to sync Genesis-to-tip history automatically with autonomous self-healing recovery.
4. Bond the `10,000 Quanthreum` validator stake and inspect peer-verified metrics directly inside Studio or on the Explorer subdomain.

## Navigation

- [Overview Portal](https://quanthreum.com/)
- [Market Architecture Comparison](https://quanthreum.com/compare)
- [Strategic Roadmap](https://quanthreum.com/future-whitepaper)
- [Technical Whitepaper](https://quanthreum.com/whitepaper)
- [Contact Official Support](https://quanthreum.com/contact)
