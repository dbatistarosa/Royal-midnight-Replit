import { Helmet } from "react-helmet-async";

const SITE_NAME = "Royal Midnight";
const BASE_URL = "https://www.royalmidnight.com";
const DEFAULT_IMAGE = `${BASE_URL}/opengraph.jpg`;

interface PageSeoProps {
  title: string;
  description: string;
  path?: string;
  image?: string;
  noIndex?: boolean;
  schema?: object | object[];
}

const SECTIONS: Record<string, string> = { services: "Services", airports: "Airport car service" };

/** Home > Services > this page, for pages inside a section. */
export function breadcrumbSchema(path: string, name: string): object | null {
  const [section, page] = path.split("/").filter(Boolean);
  if (!section || !page || !SECTIONS[section]) return null;
  // /airports has no page of its own; its parent is the airport service.
  const parent = section === "airports" ? "/services/airport-transfers" : `/${section}`;
  const crumbs = [["Home", "/"], [SECTIONS[section], parent], [name, path]];
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map(([label, to], i) => ({ "@type": "ListItem", position: i + 1, name: label, item: BASE_URL + to })),
  };
}

export function PageSeo({ title, description, path = "", image = DEFAULT_IMAGE, noIndex = false, schema }: PageSeoProps) {
  // Only brand the title when it is not branded already; otherwise the home
  // page read "Royal Midnight — … | Royal Midnight" and Google cut it to "| Royal".
  const fullTitle = title.includes(SITE_NAME) ? title : `${title} | ${SITE_NAME}`;
  const canonicalUrl = `${BASE_URL}${path}`;
  const breadcrumbs = breadcrumbSchema(path, fullTitle.replace(/ [–|] Royal Midnight$/, ""));
  const schemaList = [schema ?? [], breadcrumbs ?? []].flat();

  return (
    <Helmet>
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      {!noIndex && <link rel="canonical" href={canonicalUrl} />}
      {noIndex && <meta name="robots" content="noindex,nofollow" />}

      <meta property="og:type" content="website" />
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={canonicalUrl} />
      <meta property="og:image" content={image} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />

      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={image} />

      {/* Written into <head> when the site is built. React must not render it
          in the browser too: it is not there in the page it attaches to. */}
      {import.meta.env.SSR && schemaList.map((s, i) => (
        <script key={i} type="application/ld+json">{JSON.stringify(s)}</script>
      ))}
    </Helmet>
  );
}
