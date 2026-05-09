import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import path from "node:path";

const distDir = "/app/dist";
const port = Number(process.env.PORT || 80);
const backendBase = "http://backend:8000";

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

function setCorsHeaders(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
}

async function proxyToBackend(req, res) {
  const target = new URL(req.url, backendBase);
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value && key !== "host" && key !== "content-length") {
      headers.set(key, Array.isArray(value) ? value.join(",") : value);
    }
  }

  let body;
  if (!["GET", "HEAD"].includes(req.method || "GET")) {
    body = await new Promise((resolve, reject) => {
      const chunks = [];
      req.on("data", (chunk) => chunks.push(chunk));
      req.on("end", () => resolve(Buffer.concat(chunks)));
      req.on("error", reject);
    });
  }

  const response = await fetch(target, {
    method: req.method,
    headers,
    body,
  });

  res.writeHead(response.status, Object.fromEntries(response.headers.entries()));
  const arrayBuffer = await response.arrayBuffer();
  res.end(Buffer.from(arrayBuffer));
}

async function serveStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  let pathname = decodeURIComponent(url.pathname);

  if (pathname === "/") {
    pathname = "/index.html";
  }

  const safePath = path
    .normalize(pathname)
    .replace(/^(\.\.[/\\])+/, "")
    .replace(/^[/\\]+/, "");
  let filePath = path.join(distDir, safePath);

  try {
    const fileStat = await stat(filePath);
    if (fileStat.isDirectory()) {
      filePath = path.join(filePath, "index.html");
    }
  } catch {
    filePath = path.join(distDir, "index.html");
  }

  const ext = path.extname(filePath).toLowerCase();
  res.statusCode = 200;
  res.setHeader("Content-Type", mimeTypes[ext] || "application/octet-stream");
  createReadStream(filePath)
    .on("error", async () => {
      const fallback = await readFile(path.join(distDir, "index.html"));
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(fallback);
    })
    .pipe(res);
}

createServer(async (req, res) => {
  setCorsHeaders(res);
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }

  try {
    if (req.url?.startsWith("/api/") || req.url?.startsWith("/uploads/")) {
      await proxyToBackend(req, res);
      return;
    }
    await serveStatic(req, res);
  } catch (error) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ message: "前端服务异常", detail: error.message }));
  }
}).listen(port, "0.0.0.0", () => {
  console.log(`前端服务已启动，监听端口 ${port}`);
});
