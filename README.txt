CREATOR TRACK

Cloudflare website: https://creator-track-dashboard.powerboygaming81.workers.dev
Render: connect this GitHub repository as a Node web service; render.yaml supplies the configuration.

Cloudflare hosts the dashboard API and its daily snapshot database. Render serves the same dashboard and proxies its API requests to Cloudflare, so it uses the existing saved history. The YouTube counter uses NextCounts public channel data, so it does not need a Google Cloud API key or billing setup. NextCounts receives the public channel handle @tradwithsachin to return the public count.

The dashboard refreshes the count when opened, and Cloudflare records it every six hours. YouTube rounds public subscriber counts above 1,000, so the displayed count follows YouTube's published rounded figure.

The Instagram connection is not configured yet. Send the Instagram profile link when ready; automatic access through Meta may require an authorized Creator or Business account.
