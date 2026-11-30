import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const frontend = fileURLToPath(new URL("../", import.meta.url));
const backend = fileURLToPath(new URL("../../backend/", import.meta.url));
const host = "127.0.0.1";
const uiPort = 5174;
const apiPort = 8001;
const uiUrl = `http://${host}:${uiPort}`;
const apiUrl = `http://${host}:${apiPort}`;
const python = process.env.PYTHON || "python";
const children = [];
const cancellation = new AbortController();

function start(command, args, cwd, env = {}) {
  const child = spawn(command, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: "inherit",
  });
  const done = new Promise(resolve => {
    child.once("error", error => resolve({ error }));
    child.once("close", (code, signal) => resolve({ code, signal }));
  });
  const processHandle = { child, done };
  children.push(processHandle);
  return processHandle;
}

async function checkPort(port) {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => server.close(resolve));
  });
}

async function waitForHttp(url, service) {
  const timeout = AbortSignal.timeout(30_000);
  const signal = AbortSignal.any([cancellation.signal, timeout]);
  const serviceExited = service.done.then(({ code, signal, error }) => {
    throw error ?? new Error(`Server exited before ${url} was ready (${signal ?? code}).`);
  });

  const ready = async () => {
    while (!signal.aborted) {
      const response = await fetch(url, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(1000)]),
      }).catch(() => null);
      if (response?.ok) {
        await response.body?.cancel();
        return;
      }
      await response?.body?.cancel();
      await delay(200);
    }
    cancellation.signal.throwIfAborted();
    throw new Error(`Timed out waiting for ${url}.`);
  };

  await Promise.race([ready(), serviceExited]);
}

function stop(signal) {
  cancellation.abort(new Error(`Received ${signal}.`));
  for (const { child } of children) child.kill();
}

process.on("SIGINT", stop);
process.on("SIGTERM", stop);

const scratch = await mkdtemp(join(tmpdir(), "micro-observer-codecept-"));
try {
  await Promise.all([checkPort(uiPort), checkPort(apiPort)]);
  cancellation.signal.throwIfAborted();
  const database = join(scratch, "test.db");
  const apiEnv = {
    DATABASE_URL: `sqlite:///${database}`,
    CORS_ORIGINS: uiUrl,
    SIMULATOR_ENABLED: "false",
  };
  const seed = start(python, [join(frontend, "codecept", "seed.py"), database], backend, { PYTHONPATH: backend });
  const seeded = await seed.done;
  if (seeded.code !== 0) throw seeded.error ?? new Error("Unable to seed the CodeceptJS database.");
  cancellation.signal.throwIfAborted();

  const api = start(python, ["-m", "uvicorn", "app.main:app", "--host", host, "--port", String(apiPort)], backend, apiEnv);
  const ui = start(process.execPath, ["node_modules/vite/bin/vite.js", "--host", host, "--port", String(uiPort), "--strictPort"], frontend, {
    VITE_API_BASE_URL: apiUrl,
  });
  await Promise.all([waitForHttp(`${apiUrl}/health`, api), waitForHttp(uiUrl, ui)]);
  cancellation.signal.throwIfAborted();

  const runner = start(process.execPath, [
    "node_modules/codeceptjs/bin/codecept.js", "run", "--config", "codecept.conf.js", ...process.argv.slice(2),
  ], frontend, { CODECEPT_UI_URL: uiUrl, CODECEPT_API_URL: apiUrl });
  const { code, error } = await runner.done;
  if (error) throw error;
  process.exitCode = code ?? 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  cancellation.abort();
  for (const { child } of children.reverse()) child.kill();
  await Promise.all(children.map(({ done }) => done));
  await rm(scratch, { recursive: true, force: true });
}
