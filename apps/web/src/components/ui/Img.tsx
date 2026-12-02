import { getImageProps, type ImageProps } from "next/image";

/**
 * <img> with Next's srcset and sizes, minus the inline style getImageProps adds (no inline styles,
 * ever). An SVG is served as is (Next skips optimization for .svg). Pass loading="eager" (or
 * preload) for an image in the first view; the default is lazy.
 */
export function Img(props: ImageProps) {
  const { props: img } = getImageProps(props);
  return <img {...img} style={undefined} alt={props.alt} />;
}
