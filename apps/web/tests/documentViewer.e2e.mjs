import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(__dirname, "..");
const outDir = path.join(webRoot, "out");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
};

function makeFakeFirebaseJwt(uid, email) {
  const b64 = (obj) => Buffer.from(JSON.stringify(obj), "utf8").toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const header = b64({ alg: "RS256", typ: "JWT", kid: "e2e-kid" });
  const payload = b64({
    iss: "https://securetoken.google.com/consentvault-e2e",
    aud: "consentvault-e2e",
    auth_time: now,
    user_id: uid,
    sub: uid,
    iat: now,
    exp: now + 3600,
    email,
    email_verified: true,
    firebase: { sign_in_provider: "password" },
  });
  return `${header}.${payload}.e2e-signature`;
}

function startStaticServer(rootDir) {
  if (!fs.existsSync(rootDir)) {
    throw new Error(`Static export directory missing: ${rootDir}. Run npm.cmd run build first.`);
  }

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || "/", "http://127.0.0.1");
    let relPath = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, "");

    const candidates = [];
    if (!relPath) {
      candidates.push(path.join(rootDir, "index.html"));
    } else {
      const exact = path.join(rootDir, relPath);
      candidates.push(exact);
      candidates.push(path.join(exact, "index.html"));
      candidates.push(`${exact}.html`);
      candidates.push(path.join(rootDir, "index.html"));
    }

    const filePath = candidates.find(
      (p) => p.startsWith(rootDir) && fs.existsSync(p) && fs.statSync(p).isFile()
    );

    if (!filePath) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
    fs.createReadStream(filePath).pipe(res);
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${addr.port}`,
      });
    });
  });
}

const VIEWER_ADDRESS = "acctE2eRandom1234.docE2eRandom12345678";
const SAMPLE_TINY_PNG_B64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const FORBIDDEN_SIDEBAR_METADATA = [
  "Tier 1 Self",
  "Tier 2 Signed",
  "Format",
  "Size",
  "Category",
  "Issuer",
  "Added",
  "Encryption",
  "QR Status",
];

async function installMockRoutes(context) {
  const fakeJwt = makeFakeFirebaseJwt("e2e-student-uid", "e2e-student@example.com");

  await context.route("https://identitytoolkit.googleapis.com/**", async (route) => {
    const url = route.request().url();
    if (url.includes("accounts:signInWithPassword")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          kind: "identitytoolkit#VerifyPasswordResponse",
          localId: "e2e-student-uid",
          email: "e2e-student@example.com",
          displayName: "E2E Student",
          idToken: fakeJwt,
          registered: true,
          refreshToken: "e2e-refresh-token",
          expiresIn: "3600",
        }),
      });
    }
    if (url.includes("accounts:lookup")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          kind: "identitytoolkit#GetAccountInfoResponse",
          users: [
            {
              localId: "e2e-student-uid",
              email: "e2e-student@example.com",
              displayName: "E2E Student",
              emailVerified: true,
              validSince: "1700000000",
            },
          ],
        }),
      });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });

  await context.route("https://securetoken.googleapis.com/**", async (route) => {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        access_token: fakeJwt,
        expires_in: "3600",
        token_type: "Bearer",
        refresh_token: "e2e-refresh-token",
        id_token: fakeJwt,
        user_id: "e2e-student-uid",
        project_id: "consentvault-e2e",
      }),
    });
  });

  await context.route("**/api/**", async (route) => {
    const reqUrl = new URL(route.request().url());
    const pathname = reqUrl.pathname;
    const method = route.request().method();

    if (pathname === "/api/vault/documents" && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          documents: [
            {
              id: "doc_e2e_1",
              ownerId: "e2e-student-uid",
              docType: "marksheet",
              title: "Semester VI Marksheet",
              viewerAddress: VIEWER_ADDRESS,
              fileName: "sem6-marksheet.png",
              mimeType: "image/png",
              sizeBytes: 1024,
              trustTier: "tier1_self",
              encryptionLabel: "AES-256-GCM",
              hasSdJwt: false,
              createdAt: 1766800000000,
            },
          ],
        }),
      });
    }

    if (pathname.startsWith("/api/vault/by-address/") && method === "GET") {
      const addr = decodeURIComponent(pathname.replace("/api/vault/by-address/", ""));
      if (addr !== VIEWER_ADDRESS) {
        return route.fulfill({
          status: 404,
          contentType: "application/json",
          body: JSON.stringify({ error: "DOCUMENT_NOT_FOUND" }),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: "doc_e2e_1",
          ownerId: "e2e-student-uid",
          viewerAddress: VIEWER_ADDRESS,
          title: "Semester VI Marksheet",
          docType: "marksheet",
          trustTier: "tier1_self",
          fileName: "sem6-marksheet.png",
          mimeType: "image/png",
          sizeBytes: 1024,
          format: "image",
          previewDataUrl: `data:image/png;base64,${SAMPLE_TINY_PNG_B64}`,
          extractedFields: {
            documentCategory: "marksheet",
            fullName: "Deepak Singh Patel",
            institution: "SOIT, RGPV Bhopal",
            rollOrRefNo: "0101CS26DEMO",
            cgpaBandLabel: "8.0–8.4",
            resultStatus: "PASS",
          },
          sdJwt: null,
          payloadDecryptable: true,
          createdAt: 1766800000000,
        }),
      });
    }

    if (pathname === "/api/sessions" && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ sessions: [] }),
      });
    }

    if (pathname === "/api/sessions" && method === "POST") {
      return route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          sessionId: "ses_e2e_1",
          shareToken: "tok_e2e_random_256bit",
          purpose: "internship",
          verifierName: "Verifier",
          allowedFields: ["full_name"],
          maxViews: 1,
          expiresAt: Date.now() + 3600_000,
        }),
      });
    }

    if (pathname === "/api/firewall/check" && method === "POST") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          riskLevel: "LOW",
          warnings: [],
          recommendedFields: ["full_name"],
          trimmedFields: [],
        }),
      });
    }

    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true }),
    });
  });
}

async function signInOnPage(page, baseUrl, isMobile) {
  await page.goto(`${baseUrl}/login/`, { waitUntil: "networkidle" });
  const emailSel = isMobile ? "#mobile-login-email" : "#desktop-login-email";
  const passSel = isMobile ? "#mobile-login-password" : "#desktop-login-password";

  await page.locator(emailSel).fill("e2e-student@example.com");
  await page.locator(passSel).fill("TestPass123!");
  await page.locator('button[type="submit"]:visible').click();
  await page.waitForURL("**/dashboard/**", { timeout: 15000 });
}

async function verifyDocumentPage(page, { isMobile }) {
  await page.locator("button:visible", { hasText: "Semester VI Marksheet" }).first().click();
  await page.waitForURL(`**/document/**`, { timeout: 15000 });
  assert.ok(
    page.url().includes(`addr=${encodeURIComponent(VIEWER_ADDRESS)}`) ||
      page.url().includes(`addr=${VIEWER_ADDRESS}`),
    `Expected URL to contain viewerAddress, got ${page.url()}`
  );

  const aside = page.locator("aside");
  await aside.waitFor({ state: "visible", timeout: 10000 });
  const asideText = await aside.innerText();
  assert.ok(asideText.includes("Original"), "Sidebar must include Original");
  assert.ok(asideText.includes("CV-Digital"), "Sidebar must include CV-Digital");
  assert.ok(
    asideText.includes("Self uploaded and verified by owner"),
    "Sidebar must include owner footer"
  );
  for (const forbidden of FORBIDDEN_SIDEBAR_METADATA) {
    assert.ok(
      !asideText.includes(forbidden),
      `Sidebar must NOT include removed metadata '${forbidden}'`
    );
  }

  // Verify Back, Share, Delete are visible outside sidebar
  await page.getByRole("button", { name: /Back/i }).waitFor({ state: "visible" });
  await page.getByRole("button", { name: /Share/i }).waitFor({ state: "visible" });
  await page.getByRole("button", { name: /Delete/i }).waitFor({ state: "visible" });

  // Switch Original <-> CV-Digital
  await aside.getByRole("button", { name: "Original" }).click();
  await page.locator("img").first().waitFor({ state: "visible", timeout: 5000 });

  await aside.getByRole("button", { name: "CV-Digital" }).click();
  await page.getByText("Deepak Singh Patel").first().waitFor({ state: "visible", timeout: 5000 });
  await page.getByText("8.0–8.4").first().waitFor({ state: "visible", timeout: 5000 });

  if (!isMobile) {
    // Share modal produces /v?token=...
    await page.getByRole("button", { name: /Share/i }).click();
    await page.getByRole("button", { name: /Create Share Link/i }).click();
    await page.getByText("/v?token=tok_e2e_random_256bit").waitFor({ state: "visible", timeout: 5000 });
    await page.getByRole("button", { name: "Close" }).click();
  } else {
    // 390px mobile viewport must have zero horizontal overflow
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    assert.equal(overflow, false, "Mobile 390px layout must have zero horizontal overflow");
  }
}

async function main() {
  const providedBase = process.env.BASE_URL?.trim();
  const serverHandle = providedBase ? null : await startStaticServer(outDir);
  const baseUrl = (providedBase || serverHandle.baseUrl).replace(/\/+$/, "");

  const browser = await chromium.launch({ headless: true });
  try {
    // 1. Desktop (1280x800) verification
    const desktopCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await installMockRoutes(desktopCtx);
    const desktopPage = await desktopCtx.newPage();
    await signInOnPage(desktopPage, baseUrl, false);
    await verifyDocumentPage(desktopPage, { isMobile: false });
    await desktopCtx.close();

    // 2. Mobile (390x844) verification
    const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await installMockRoutes(mobileCtx);
    const mobilePage = await mobileCtx.newPage();
    await signInOnPage(mobilePage, baseUrl, true);
    await verifyDocumentPage(mobilePage, { isMobile: true });
    await mobileCtx.close();

    console.log("PASS: Desktop (1280px) & Mobile (390px) Document Viewer E2E checks succeeded.");
  } finally {
    await browser.close();
    if (serverHandle) {
      serverHandle.server.close();
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
