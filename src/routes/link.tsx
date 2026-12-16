import { Hono } from "hono";
import { getLink, getClicks, linkStatus, consumeClick } from "../../lib/store/index.js";
import { hashPassword } from "../../lib/auth.js";
import { allowUnlockAttempt } from "../../lib/ratelimit.js";
import { clientIp } from "../util.js";
import { Layout } from "../views/layout.js";
import { ExpiredPage, MaxedPage, PasswordPage } from "../views/slug.js";
import { NotFoundPage } from "../views/not-found.js";

export const link = new Hono();

// tel: destinations get a tiny page instead of a bare 302: some mobile
// browsers ignore a redirect to a non-http scheme, a tap on the button always works.
function telPage(url: string): string {
  const num = url.slice(4).replace(/[^+\d]/g, "");
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="0;url=tel:${num}"><title>Appeler ${num}</title>
<style>body{font-family:system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0}
a{font-size:1.4rem;padding:1rem 2rem;border-radius:999px;background:#0b7a5a;color:#fff;text-decoration:none}</style>
</head><body><a href="tel:${num}">Appeler ${num}</a>
<script>location.href="tel:${num}"</script></body></html>`;
}


// GET /:slug — resolve a short link. Renders a status card when it can't
// redirect (missing / expired / maxed / password-gated), else 302s to the URL.
link.get("/:slug", async (c) => {
  const slug = c.req.param("slug");

  const rec = await getLink(slug);
  if (!rec) {
    return c.html(
      <Layout title="Link not found — Cut">
        <NotFoundPage />
      </Layout>,
      404,
    );
  }

  const status = linkStatus(rec, await getClicks(slug));
  if (status === "expired") {
    return c.html(
      <Layout title="Link expired — Cut">
        <ExpiredPage />
      </Layout>,
    );
  }
  if (status === "maxed") {
    return c.html(
      <Layout title="Link inactive — Cut">
        <MaxedPage />
      </Layout>,
    );
  }

  // Password-gated: render the unlock form instead of redirecting.
  if (rec.passwordHash) {
    return c.html(
      <Layout title="Protected link — Cut">
        <PasswordPage slug={slug} error={c.req.query("error")} />
      </Layout>,
    );
  }

  // Open link: count the click and send them on their way.
  if (!(await consumeClick(slug, rec))) {
    return c.html(
      <Layout title="Link inactive — Cut">
        <MaxedPage />
      </Layout>,
    );
  }
  if (rec.url.startsWith("tel:")) return c.html(telPage(rec.url));
  return c.redirect(rec.url);
});

// POST /:slug/unlock — verify a per-link password, count the click, redirect.
link.post("/:slug/unlock", async (c) => {
  const slug = c.req.param("slug");
  const body = await c.req.parseBody();
  const password = String(body.password ?? "");

  if (!(await allowUnlockAttempt(clientIp(c), slug))) {
    return c.redirect(`/${slug}?error=ratelimited`);
  }

  const rec = await getLink(slug);
  if (!rec) return c.redirect(`/${slug}`);
  if (linkStatus(rec, await getClicks(slug)) !== "active") return c.redirect(`/${slug}`);
  if (!rec.passwordHash || rec.passwordHash !== hashPassword(password)) {
    return c.redirect(`/${slug}?error=invalid`);
  }
  if (!(await consumeClick(slug, rec))) return c.redirect(`/${slug}`);
  if (rec.url.startsWith("tel:")) return c.html(telPage(rec.url));
  return c.redirect(rec.url);
});
