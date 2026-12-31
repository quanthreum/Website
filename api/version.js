module.exports = (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  return res.status(200).json({
    name: "Quanthreum Studio",
    channel: "mainnet-ready",
    releaseDate: "2026-12-18",
    formattedDate: "December 18, 2026",
    downloadUrl: "https://quanthreum.com/start",
    releaseNotes: "Quanthreum Studio: decentralized global peer mesh, append-only indexed ledger, autonomous self-healing node recovery, and Cold Safe Vault custody.",
    timestamp: Date.now()
  });
};
