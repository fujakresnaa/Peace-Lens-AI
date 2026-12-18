"use client";

import { useServerInsertedHTML } from "next/navigation";
import { useRef } from "react";

const COLOR_SCHEME_INIT_SCRIPT = `(function(){try{var saved=localStorage.getItem("color-scheme");if(saved==="light"||saved==="dark"){document.documentElement.setAttribute("data-color-scheme",saved);document.documentElement.style.colorScheme=saved;var meta=document.querySelector('meta[name="color-scheme"]');if(meta)meta.setAttribute("content",saved);}}catch(e){}})();`;

export function ColorSchemeScript() {
  const insertedRef = useRef(false);

  useServerInsertedHTML(() => {
    if (insertedRef.current) return null;
    insertedRef.current = true;
    return (
      <script
        id="peacelens-color-scheme-init"
        dangerouslySetInnerHTML={{ __html: COLOR_SCHEME_INIT_SCRIPT }}
      />
    );
  });

  return null;
}
