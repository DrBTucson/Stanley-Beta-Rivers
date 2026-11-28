# River & Rise

A responsive, embeddable fishing-river guide for Michigan, Pennsylvania, California, Montana, Wyoming, North Carolina, South Carolina, New York, Washington, Idaho, Arkansas, and Colorado. Each state has ten curated river picks. The list is an editorial guide—not a data-backed ranking—and is not an endorsement of current fishing conditions.

## Run and host

This is a dependency-free static site. For GitHub Pages, merge the files to `main`, then open the repository's **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and `/(root)`, and save. When the deployment finishes, the page will be at `https://drbtucson.github.io/Stanley-Beta-Rivers/`. Open that URL to verify it; live USGS requests require an HTTPS or local web server, not a `file://` URL. If Pages is unavailable for this repository, any HTTPS static host (such as Netlify) works.

To embed it in another site, replace the example URL with the HTTPS URL where this folder is hosted:

```html
<iframe
  src="https://drbtucson.github.io/Stanley-Beta-Rivers/"
  title="River &amp; Rise fishing river guide"
  loading="lazy"
  style="width:100%;height:1100px;border:0"
></iframe>
```

Paste the iframe into the guide's page or the fly shop's website where the widget should appear. The page is responsive and can be resized to fit a phone or desktop layout; increase the iframe height if the host page shows an inner scrollbar.

## USGS streamflow

Each river card links to a Google Maps search for nearby fly shops. The shop CTA opens an email to `info@stanleycanyon.com` with fields for a shop's name, service area, contact information, website, and rivers served. Affiliate requests are reviewed manually; the static site does not accept or publish unreviewed submissions.

When a state is selected, the widget queries the USGS Water Data OGC API for each river using its search text plus the state's two-digit FIPS `state_code` and stream site type. It reads station identifiers from `properties.id` and queries discharge using parameter code `00060` and the API's `time` interval. When several possible stations match, the first is shown by default and a selector lets the visitor choose another. The station name, reported unit, latest available timestamp, and a link to the USGS station page are shown with the value. Readings are station-specific and may be delayed or absent.

USGS station names do not always match river names exactly, and a station may be on a tributary, canal, or a different reach with the same name. The widget uses name matching as a discovery aid, not a verified geographic association; check the linked USGS station and its location before relying on the reading. No match, API errors, and missing recent readings are shown explicitly rather than presented as zero flow. The USGS service and its availability are outside this project's control.

## Guide curation

The 120 entries are curated starting points based on general angling recognition and diversity of fishing water, not a comparative scoring system. River cards include three regional fly-box starter patterns, with alternatives for selected steelhead and warmwater fisheries. They are general suggestions, not river-specific hatch reports; confirm seasonal patterns and fishing regulations with local sources before a trip. The guide links to the selected state's official fishing-regulation page and to any matched USGS station.
