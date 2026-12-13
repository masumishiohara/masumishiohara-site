"""Lazy images may not have a current request until the next rendering turn."""


def await_photos(page, selector):
    page.locator(selector).evaluate_all("""async roots=>{
      for (const root of roots) {
        const doc = root.contentDocument || root.ownerDocument;
        await doc.fonts.ready;
        const images = Array.from(doc.images);
        for (const img of images) img.loading = 'eager';
        const deadline = performance.now() + 20000;
        for (const img of images) {
          while (!img.complete || !img.naturalWidth) {
            if (performance.now() >= deadline)
              throw Error("Missing image: " + (img.dataset.workId || img.getAttribute('src')));
            await new Promise(resolve=>setTimeout(resolve,50));
          }
          try { await img.decode(); }
          catch { throw Error("Image decode failed: " + (img.dataset.workId || img.getAttribute('src'))); }
        }
      }
    }""")
