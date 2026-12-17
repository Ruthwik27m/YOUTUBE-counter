CREATOR TRACK

Cloudflare website: https://creator-track-dashboard.powerboygaming81.workers.dev
Render: connect this GitHub repository as a Node web service; render.yaml supplies the configuration.

Cloudflare hosts the dashboard API and its daily snapshot database. Render serves the same dashboard and proxies its API requests to Cloudflare, so it uses the existing saved history. YouTube @tradwithsachin and Instagram @sachintradezz use NextCounts public profile data, so no Google Cloud API key or Instagram login is needed. Public third-party counts may be cached or delayed and can change if the provider's access changes.

The dashboard refreshes the count when opened, and Cloudflare records it every six hours. YouTube rounds public subscriber counts above 1,000, so the displayed count follows YouTube's published rounded figure.

The Cloudflare Worker logs both public counts every six hours and returns daily history to the dashboard.
