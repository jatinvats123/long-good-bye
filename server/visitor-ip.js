// Behind Render every request arrives from its proxy, so use the visitor address the proxy reports.
// Elsewhere those headers could be faked, so only the direct connection counts.
export const visitorIp=req=>(process.env.RENDER&&(req.get('cf-connecting-ip')||req.get('x-forwarded-for')?.split(',')[0].trim()))||req.ip;
