import './global.css';

import { AppProviders } from '@/components/providers/app-providers';

export const metadata = {
  title: {
    // Neutral until BrandDocumentMeta / cached title takes over.
    // Avoid sticking "Laam CRM" after soft-nav + reload races.
    default: 'Laam',
    template: '%s',
  },
  description: 'Laam enterprise SaaS CRM',
  // First paint before BrandDocumentMeta runs — default mark, never the Next “N”.
  icons: {
    icon: [
      { url: '/images/brand/favicon.png', type: 'image/png', sizes: '900x686' },
      { url: '/favicon.png', type: 'image/png', sizes: '900x686' },
    ],
    shortcut: '/images/brand/favicon.png',
    apple: '/images/brand/favicon.png',
  },
};

/**
 * Before React: restore last tab title + favicon so reload does not flash the
 * static leaf icon / generic title for a few ms.
 */
const BRAND_DOCUMENT_BOOT_SCRIPT = `(function(){
  try {
    var host = location.hostname;
    var title = sessionStorage.getItem('laam_doc_title:' + host);
    if (title) document.title = title;
    var href = sessionStorage.getItem('laam_doc_favicon:' + host);
    if (!href) return;
    function isIconRel(rel) {
      if (!rel) return false;
      var p = rel.toLowerCase().split(/\\s+/);
      return p.indexOf('icon') >= 0 || p.indexOf('shortcut') >= 0 || p.indexOf('apple-touch-icon') >= 0;
    }
    function apply() {
      var links = document.querySelectorAll('link[rel]');
      var found = false;
      for (var i = 0; i < links.length; i++) {
        var link = links[i];
        if (!isIconRel(link.getAttribute('rel') || '')) continue;
        found = true;
        if (link.getAttribute('href') !== href) link.setAttribute('href', href);
        link.removeAttribute('sizes');
      }
      if (!found && document.head) {
        var l = document.createElement('link');
        l.rel = 'icon';
        l.href = href;
        document.head.appendChild(l);
      }
    }
    apply();
    if (!document.head) return;
    var obs = new MutationObserver(apply);
    obs.observe(document.head, { childList: true, subtree: true });
    setTimeout(function () { try { obs.disconnect(); } catch (e) {} }, 4000);
  } catch (e) {}
})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{ __html: BRAND_DOCUMENT_BOOT_SCRIPT }}
        />
      </head>
      <body className="min-h-screen antialiased">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
