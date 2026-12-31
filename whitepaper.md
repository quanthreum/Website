# Quanthreum Technical Whitepaper · Decentralized Layer 1 Architecture

> Formal technical specification of **Quanthreum**: Quantum-Safe symmetric hashing, decentralized parallel DAG peer mesh, append-only indexed ledger stability, autonomous self-healing nodes, Cold Safe Vault custody, and 100M hard-cap tokenomics.

- **Canonical URL**: https://quanthreum.com/whitepaper

## 1. Abstract & Quantum Threat Model
Classical elliptic-curve signatures fail in polynomial time as large-scale quantum hardware matures. **Quanthreum** avoids vulnerable curve and structured lattice assumptions in core verification and anchors custody with `512`-bit entropy seeds, preserving `256` bits of unbreakable security against Grover search.

## 2. Modular Quantum-Safe Security Engine
- **Hash-Tree Default**: Parallel one-time symmetric hash signing (`<1 ms` verify) protects Cold Safe Vaults and active validators.
- **Stateless Backup & Fast Payment Tiers**: Modular verification upgrades smoothly without disruptive hard forks.
- **Encrypted P2P Channels**: Ephemeral key wrapping and pinned mutual TLS protect peer mempool gossip against passive interception.

## 3. Compact Proof Folding & Append-Only Ledger
Validators batch `5,000` proofs off-chain into a compact `64`-byte commitment for constant-time verification, while an append-only byte-offset indexed ledger delivers `O(1)` range reads and continuous 24/7 uptime.

## 4. Decentralized Peer Mesh & Autonomous Self-Healing
- **Parallel Block Ordering**: Global validators order blocks across a `3s` cadence peer mesh without a central leader-election server.
- **Global Historical Catch-Up**: New nodes discover peers via global gossip, support NAT traversal via outbound relays, and verify Genesis-to-tip block continuity.
- **Self-Healing Watchdog**: Embedded recovery automatically repairs truncated storage tails, missing block gaps, and stalled peer links.

## 5. Validator Custody, Slashing & Tokenomics

| Parameter | Specification |
|---|---|
| Minimum Validator Bond | `10,000 Quanthreum` |
| Daily Reward Cap & Yield | Up to `130.00 Quanthreum/day` (`8.5%` to `12.0%` baseline APR) |
| Settlement Sweep Cycle | Automated `7`-day Cold Safe Vault sweep |
| Slashing Penalties | `0.1%` downtime penalty; `10%` slash on equivocation |
| Total Supply Equation | `S(t) = S_genesis + Sum Mint - Sum Burn` capped at `100,000,000 Quanthreum` |
| Burn / Subsidy Rule | `100%` protocol base-fee burn vs. `0.004513888` per-block subsidy |
| Allocation Breakdown | `40%` Institutional (`40M`), `30%` Validator Pool (`30M`), `20%` Ecosystem (`20M`), `10%` Genesis (`10M`) |

## Navigation

- [Overview Portal](https://quanthreum.com/)
- [Get Started](https://quanthreum.com/start)
- [Market Architecture Comparison](https://quanthreum.com/compare)
- [Strategic Roadmap](https://quanthreum.com/future-whitepaper)
- [Contact Official Support](https://quanthreum.com/contact)
