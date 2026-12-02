import { MTRC_LOGOS, type MtrcLogoVariant } from "@/lib/marks";
import { Img } from "./Img";
import styles from "./MtrcLogo.module.css";

type Props = {
  /** io-lockup (MTRC.io, the default), compact (M.io), wordmark, reading-mark, mark-wordmark. */
  variant?: MtrcLogoVariant;
  /** Rendered height: sm 1rem, md 1.25rem (default), lg 2rem. Width follows the artwork. */
  size?: "sm" | "md" | "lg";
  /** Overrides the default alt text; pass "" when a visible label already names MTRC. */
  alt?: string;
  className?: string;
  /** "lazy" below the fold (the footer credit): also keeps it out of the page's preloads. Default "eager". */
  loading?: "eager" | "lazy";
};

/** MTRC's logos, for attribution only. Never recolored, never wp2next's own mark. */
export function MtrcLogo({ variant = "io-lockup", size = "md", alt, className, loading }: Props) {
  const { image, alt: defaultAlt } = MTRC_LOGOS[variant];
  return (
    <Img
      className={className ? `${styles.logo} ${className}` : styles.logo}
      data-size={size}
      data-variant={variant}
      src={image.src}
      width={image.width}
      height={image.height}
      alt={alt ?? defaultAlt}
      loading={loading ?? "eager"}
      decoding="async"
    />
  );
}
