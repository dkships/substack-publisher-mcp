# substack-publisher-mcp

Ask Claude, Cursor, or any MCP client about your Substack: which posts got opened, how subscriber counts moved, what you wrote about a topic last year. This MCP server connects them to Substack's official [Publisher API](https://publisher-api.substack.com/v1/docs/).

<p>
<picture>
  <source media="(max-width: 600px)" srcset="assets/hero-narrow.svg">
  <img src="assets/hero-wide.svg" alt="Example question, &quot;How many subscribers did I gain this month?&quot;, answered with a 30-day subscriber chart. Sample data.">
</picture>
</p>

It is read-only by default. Tools that add subscribers or give away paid access stay off until you [turn them on](#write-tools-opt-in).

[![CI](https://github.com/dkships/substack-publisher-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/dkships/substack-publisher-mcp/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

This is an unofficial community project. Substack, Inc. does not endorse or support it.

## Quick start

You need two things:

- **Node.js 22 or later.** Check with `node --version`.
- **A Substack Publisher API key**, from your publication's Substack dashboard. If you don't see a Publisher API option there, it may not be enabled for your publication yet.

### 1. Install

```bash
git clone https://github.com/dkships/substack-publisher-mcp.git
cd substack-publisher-mcp
npm install
```

`npm install` also builds the server. The package is not on npm yet, so install it from this repository, not with `npx`.

### 2. Connect your client

**Claude Code.** Run this from the cloned folder:

```bash
claude mcp add substack -e SUBSTACK_API_KEY=your-api-key-here -- node "$PWD/dist/index.js"
```

That adds the server to the current project only. Add `--scope user` after `add` to use it everywhere.

**Claude Desktop, Cursor, and other clients.** Add this to the client's MCP config file, with the full path to your clone:

```json
{
  "mcpServers": {
    "substack": {
      "command": "node",
      "args": ["/path/to/substack-publisher-mcp/dist/index.js"],
      "env": {
        "SUBSTACK_API_KEY": "your-api-key-here"
      }
    }
  }
}
```

Config file locations:

- Claude Desktop on macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Claude Desktop on Windows: `%APPDATA%\Claude\claude_desktop_config.json`
- Cursor: `.cursor/mcp.json` in your project

Restart the client afterwards. Servers load at startup.

### 3. Ask something

- *"How many opens and clicks did my latest post get?"*
- *"Compare my last five posts by new paid subscriptions."*
- *"What have I written about pricing?"*
- *"How did my subscriber count change over the last 30 days?"*
- *"Is jane@example.com a paying subscriber?"*

There is also a [recorded session in Claude Code](demo.gif) (February 2026, version 1.0). If an AI agent is doing the install, point it at [llms-install.md](llms-install.md).

## Which Substack MCP server should you use?

| Server | Best if |
|---|---|
| [Substack's own](https://support.substack.com/hc/en-us/articles/50834026608916) | You are an admin of a Bestseller publication and want hosted, read-only dashboard data such as revenue, retention, and traffic. You sign in; there is nothing to install. |
| This one | You have a Publisher API key and want to search and read your posts, pull stats, look up subscribers, or work across several publications. |
| Servers that use your session cookie, such as [conorbronsdon/substack-mcp](https://github.com/conorbronsdon/substack-mcp) | You want to write drafts or publish Notes, which the Publisher API doesn't offer. |

Checked December 2026.

## Tools

| Tool | What it does |
|---|---|
| `list_publications` | Lists the publications you configured. |
| `list_posts` | Lists published posts. Filter with `startDate`, `endDate`, `type`, or `sectionId`; order with `sortBy`; page with `maxResults` and `next`. |
| `search_posts` | Searches the full text of published posts for `query`. Returns up to `maxResults` (1-100, default 20). |
| `get_post` | Gets one post and its body by `urlSlug`. |
| `get_post_stats` | Gets opens, clicks, views, new subscriptions, and estimated revenue for one post by `urlSlug`. |
| `get_subscriber_counts` | Gets daily subscriber counts by type, between `startDate` and `endDate`. |
| `get_subscriber` | Looks up one subscriber by `email`. |

With several publications configured, every tool except `list_publications` also needs `publication`.

**Post bodies** come back as Markdown. Substack sends a JSON-encoded ProseMirror document, typically about twice the size; pass `bodyFormat: "prosemirror"` for that, or `"none"` for metadata only. Embeds and other nodes without text show up as a marker such as `[youtube2 omitted]`.

**Dates** are `YYYY-MM-DD`. `endDate` is exclusive in `list_posts` and inclusive in `get_subscriber_counts`.

**Sections:** each post has a `section` (`{ id, name, slug }`, or `null` for the main publication). Pass its `id` as `sectionId` to list only that section.

**Misspelled arguments** are rejected, so a typo can't silently fall back to a default.

### Write tools (opt-in)

Two tools change subscriber data. They are not registered unless you set `SUBSTACK_ENABLE_WRITE_TOOLS` to `true` in the server's `env`:

```json
"env": {
  "SUBSTACK_API_KEY": "your-api-key-here",
  "SUBSTACK_ENABLE_WRITE_TOOLS": "true"
}
```

| Tool | What it does |
|---|---|
| `import_subscribers` | Subscribes up to 100 `emailAddresses`. Optional: `sendWelcomeEmails`, `source`. |
| `comp_subscription` | Gives an `email` free access to a paid subscription for `subscriptionLength` (days, or `"lifetime"`) or until `expirationDate`. Optional: `sendWelcomeEmails`, `sectionEmailSettings`. |

Both act on your live publication and neither can be undone through this server:

- `import_subscribers` emails every address a welcome message unless `sendWelcomeEmails` is `false`. Substack queues the import, so the tool returns `{ "status": "accepted", "submitted": <count> }` before the subscribers appear.
- `comp_subscription` creates a subscription if the address has none and extends an existing paid one. With neither `subscriptionLength` nor `expirationDate` it comps 30 days; passing both is an error. It returns the new `expirationDate`.

If a write times out or Substack returns a server error, the message says the change may still have been applied. Check before trying again: a repeat can extend a comp or send a second welcome email.

Keep your MCP client's approval prompt on for these tools. Post bodies and subscriber data are untrusted text, and an agent that reads them with auto-approved write tools could be talked into comping an address you never chose.

### Example responses

<details>
<summary><code>get_subscriber_counts</code></summary>

```json
[
  {
    "date": "2025-01-15",
    "total_email_subscribers": 25000,
    "paid_subscribers": 500,
    "free_trial_subscribers": 10,
    "comp_subscribers": 50,
    "gift_subscribers": 15,
    "lifetime_subscribers": 0,
    "founding_subscribers": 25
  }
]
```
</details>

<details>
<summary><code>get_post_stats</code></summary>

```json
{
  "clicks": 320,
  "opens": 5400,
  "post_id": 12345678,
  "recipients": 10000,
  "views": 6100,
  "new_free_subscriptions": 80,
  "new_paid_subscriptions": 5,
  "estimated_revenue_increase": 400
}
```

Podcast and video posts add `podcast_downloads`, `podcast_preview_downloads`, `apple_podcasts_downloads`, `apple_podcasts_downloads_day30`, `spotify_downloads`, `spotify_preview_downloads`, `video_plays`, and `video_minutes_watched` when Substack has them.
</details>

<details>
<summary><code>list_posts</code></summary>

```json
{
  "posts": [
    {
      "post_id": 12345678,
      "title": "My Latest Post",
      "audience": "only_paid",
      "subtitle": "A deep dive into the topic",
      "postDate": "2025-01-15T12:00:00.000Z",
      "urlSlug": "my-latest-post",
      "coverImage": "https://substackcdn.com/image/...",
      "section": { "id": 4821, "name": "Deep Dives", "slug": "deep-dives" }
    }
  ],
  "next": "abc123cursor"
}
```

`next` is `null` on the last page. `section` is `null` for posts in the main publication.
</details>

## Multiple publications

Set one key per publication, named `SUBSTACK_API_KEY_<NAME>`:

```json
{
  "mcpServers": {
    "substack": {
      "command": "node",
      "args": ["/path/to/substack-publisher-mcp/dist/index.js"],
      "env": {
        "SUBSTACK_API_KEY_MAIN": "your-main-blog-key",
        "SUBSTACK_API_KEY_TECH": "your-tech-newsletter-key",
        "SUBSTACK_API_KEY_COMPANY": "your-company-updates-key"
      }
    }
  }
}
```

Then name the publication when you ask:

- *"Show me subscriber counts for main"*
- *"List recent posts from the tech publication"*

## Troubleshooting

| Problem | Fix |
|---|---|
| `Unauthorized` error | Verify your API key is correct. The key goes directly in the `authorization` header with no `Bearer` prefix. |
| `... duplicates publication ...` or `... ignoring it` on startup | Two env vars map to the same publication name (names are case-insensitive, and `SUBSTACK_API_KEY` is `default`), or a key is malformed. Rename or remove the extra variable. |
| Server won't start | Run `npm install` in the cloned folder and check that `dist/index.js` exists. After `git pull`, run it again. |
| `No API keys configured` | Set `SUBSTACK_API_KEY` or `SUBSTACK_API_KEY_<NAME>` in your MCP client config. |
| `import_subscribers` / `comp_subscription` missing | Write tools are off by default. Set `SUBSTACK_ENABLE_WRITE_TOOLS` to `true` and restart the client. |
| Server doesn't appear in your client | Check the config file is valid JSON (no trailing commas), then restart the client. |
| `command not found` / `spawn node ENOENT` | Node.js isn't installed or isn't on your PATH. Check `node --version`. |
| `Unrecognized key` | An argument name is misspelled or belongs to another tool. The message names it. |
| Still stuck | Check your client's MCP logs. Claude Desktop on macOS: `~/Library/Logs/Claude/mcp*.log`. |

## More

- [Publisher API docs](https://publisher-api.substack.com/v1/docs/): Substack's reference for the data and rate limits (you need to be signed in to Substack)
- [CONTRIBUTING.md](CONTRIBUTING.md): how to set up and send a change
- [SECURITY.md](SECURITY.md): how your key and data are handled, and how to report a vulnerability
- [CHANGELOG.md](CHANGELOG.md): what changed in each version

MIT licensed; see [LICENSE](LICENSE). Substack is a trademark of Substack, Inc., used here only to describe what this project works with.
