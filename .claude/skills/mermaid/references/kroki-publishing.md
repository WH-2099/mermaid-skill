# Publishing Mermaid Diagrams via Kroki

[Kroki.io](https://kroki.io) renders Mermaid source into images on demand. Useful for surfaces that don't render Mermaid natively: plain Markdown viewers, email, Slack uploads, exported PDFs, GitHub issue bodies on older renderers, etc.

> **Privacy warning:** `kroki.io` is a public service — your diagram source is sent to a third party. Do not publish confidential content. Self-host instead (see bottom).

## Supported Output Formats (Mermaid)

- `svg` — recommended default, scalable, small payload
- `png` — for surfaces that reject inline SVG

## Method 1 — GET URL (encoded source in path)

Best for embedding in Markdown as an `![](...)` image.

### URL format

```
https://kroki.io/mermaid/<format>/<encoded>
```

Where `<encoded>` = URL-safe base64 of deflate-compressed source.

### Encoding (Python)

```python
import base64, zlib

def kroki_url(src: str, fmt: str = "svg") -> str:
    encoded = base64.urlsafe_b64encode(zlib.compress(src.encode("utf-8"), 9)).decode("ascii")
    return f"https://kroki.io/mermaid/{fmt}/{encoded}"
```

### Encoding (JavaScript)

```javascript
import pako from "pako";

function krokiUrl(src, fmt = "svg") {
  const data = new TextEncoder().encode(src);
  const compressed = pako.deflate(data, { level: 9 });
  const b64 = btoa(String.fromCharCode(...compressed))
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  return `https://kroki.io/mermaid/${fmt}/${b64}`;
}
```

### Markdown embed

```markdown
![Architecture](https://kroki.io/mermaid/svg/eNpLyUwvSizIUHBXqPZIzcnJ11Ho7lEISCwqyU8sUSjPTM5PqQQAo5oMqg==)
```

### Encoding precedence

JSON body → HTTP header → query parameter. For URL embedding only the path encoding matters.

## Method 2 — POST raw source (CLI / long diagrams)

URL-encoded paths can hit browser/proxy limits (~2KB practical). For long diagrams, POST raw body:

```bash
curl https://kroki.io/mermaid/svg \
  --data-binary @diagram.mmd \
  -H "Content-Type: text/plain" \
  -o diagram.svg
```

Or pipe inline:

```bash
echo 'graph TD; A-->B' | curl https://kroki.io/mermaid/svg --data-binary @- -o diagram.svg
```

## Method 3 — JSON POST (programmatic)

```bash
curl https://kroki.io/ \
  -H 'Content-Type: application/json' \
  -d '{
    "diagram_source": "graph TD; A-->B",
    "diagram_type": "mermaid",
    "output_format": "svg"
  }' \
  -o diagram.svg
```

Optional `diagram_options` field forwards configuration to Mermaid.

## Self-Hosting

For private / confidential diagrams, run Kroki locally:

```bash
docker run -d -p 8000:8000 yuzutech/kroki
# then use http://localhost:8000/mermaid/svg/... instead of https://kroki.io/...
```

Mermaid is rendered in a separate companion container; for full self-hosted Mermaid support use the docker-compose published in the [Kroki install docs](https://docs.kroki.io/kroki/setup/install/).

## Quick Decision Guide

| Need                              | Use        |
|-----------------------------------|------------|
| Embed in Markdown / README        | Method 1   |
| Diagram > ~2KB or scripted export | Method 2   |
| Programmatic from app code        | Method 3   |
| Confidential content              | Self-host  |
