const http = require('http');

const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (chunk) => (body += chunk));
  req.on('end', () => {
    try {
      const payload = JSON.parse(body);
      console.log(`[RMS] event=${payload.event} eventId=${payload.eventId} resident=${payload.residentId}`);
    } catch {
      console.log('[RMS] Received non-JSON body');
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok' }));
  });
});

server.listen(3001, () => console.log('Mock RMS listening on http://localhost:3001/webhook'));
