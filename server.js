const express = require('express');
const Docker = require('dockerode');

const app = express();
const docker = new Docker({ socketPath: '/var/run/docker.sock' });
const PORT = 5050;

// Comma-separated container names to show. Empty/unset means show all containers.
const visibleContainers = (process.env.CONTAINERS || '')
  .split(',')
  .map(name => name.trim())
  .filter(Boolean);

// Enable CORS for the allowed frontends only (comma-separated URLs, or * to allow all)
const allowedOrigins = (process.env.CORS_ALLOWED_ORIGINS || '*')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (allowedOrigins.includes('*')) {
    res.setHeader('Access-Control-Allow-Origin', '*');
  } else if (origin) {
    try {
      const requestOrigin = new URL(origin);
      const isAllowed = allowedOrigins.some(allowed => {
        const allowedOrigin = new URL(allowed);
        return requestOrigin.hostname === allowedOrigin.hostname &&
               requestOrigin.protocol === allowedOrigin.protocol;
      });
      if (isAllowed) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
      }
    } catch (err) {
      // Ignore malformed Origin headers
    }
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

// API Endpoint to fetch all containers
app.get('/api/containers', async (req, res) => {
  try {
    const containers = await docker.listContainers({ all: true });
    const formatted = containers
      .map(c => ({
        name: c.Names[0].replace(/^\//, ''), // Remove leading slash
        image: c.Image,
        state: c.State,   // e.g., 'running', 'exited'
        status: c.Status  // e.g., 'Up 3 hours', 'Exited (0) 2 days ago'
      }))
      .filter(c => visibleContainers.length === 0 || visibleContainers.includes(c.name))
      .sort((a, b) => a.name.localeCompare(b.name));

    res.json(formatted);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Serve the Dashboard HTML
app.get('/', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html lang="en">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Docker Container Status</title>
        <style>
            body { font-family: system-ui, sans-serif; background: #0f172a; color: #f8fafc; padding: 2rem; }
            h1 { font-size: 1.5rem; margin-bottom: 1.5rem; }
            table { width: 100%; border-collapse: collapse; background: #1e293b; border-radius: 8px; overflow: hidden; }
            th, td { padding: 12px 16px; text-align: left; border-bottom: 1px solid #334155; }
            th { background: #0f172a; color: #94a3b8; font-size: 0.85rem; text-transform: uppercase; }
            .badge { padding: 4px 8px; border-radius: 999px; font-size: 0.8rem; font-weight: 600; }
            .running { background: #065f46; color: #34d399; }
            .exited { background: #7f1d1d; color: #f87171; }
            .other { background: #78350f; color: #fbbf24; }
        </style>
    </head>
    <body>
        <h1>Server Containers <span id="last-updated" style="font-size: 0.85rem; color: #94a3b8; font-weight: normal;"></span></h1>
        <table>
            <thead>
                <tr>
                    <th>Name</th>
                    <th>Image</th>
                    <th>State</th>
                    <th>Status / Uptime</th>
                </tr>
            </thead>
            <tbody id="container-list"></tbody>
        </table>

        <script>
            async function fetchContainers() {
                const res = await fetch('/api/containers');
                const data = await res.json();
                const tbody = document.getElementById('container-list');
                
                tbody.innerHTML = data.map(c => {
                    const badgeClass = c.state === 'running' ? 'running' : (c.state === 'exited' ? 'exited' : 'other');
                    return \`
                        <tr>
                            <td><strong>\${c.name}</strong></td>
                            <td>\${c.image}</td>
                            <td><span class="badge \${badgeClass}">\${c.state}</span></td>
                            <td>\${c.status}</td>
                        </tr>
                    \`;
                }).join('');
                
                document.getElementById('last-updated').textContent = '(Updated: ' + new Date().toLocaleTimeString() + ')';
            }

            fetchContainers();
            setInterval(fetchContainers, 5000);
        </script>
    </body>
    </html>
  `);
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Docker dashboard running on http://0.0.0.0:${PORT}`);
});

