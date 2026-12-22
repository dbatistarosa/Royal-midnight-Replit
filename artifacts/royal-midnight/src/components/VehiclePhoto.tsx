import type { ImgHTMLAttributes } from "react";
import { photoUrl, type PhotoWidth } from "@/lib/images";

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "srcSet"> & { src: string; alt: string };

/** A vehicle photo at a sensible size, falling back to the original file. */
export function VehiclePhoto({ src, ...rest }: Props) {
  const at = (width: PhotoWidth) => photoUrl(src, width);
  const resized = at(1200) !== src;
  return (
    <img
      {...rest}
      src={at(1200)}
      srcSet={resized ? `${at(640)} 640w, ${at(1200)} 1200w` : undefined}
      loading="lazy"
      decoding="async"
      onError={resized ? (e) => {
        const img = e.currentTarget;
        if (img.getAttribute("src") === src) return;
        img.removeAttribute("srcset");
        img.src = src;
      } : undefined}
    />
  );
}
