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
          // Force a paint and read back pixels. An asynchronous decode request
          // can be cancelled by Chromium when many large JPEGs share a page.
          const canvas = doc.createElement('canvas');
          canvas.width = canvas.height = 16;
          const context = canvas.getContext('2d');
          context.drawImage(img,0,0,16,16);
          const pixels = context.getImageData(0,0,16,16).data;
          if (!pixels.some((v,i)=>i%4===3 && v>0))
            throw Error("Empty image: " + (img.dataset.workId || img.getAttribute('src')));
        }
      }
    }""")
