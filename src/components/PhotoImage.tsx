import { useState } from "react";

// 图片容错组件：加载失败回退纯渐变，绝不出现破图标；写明宽高防 CLS。
export function PhotoImage({
  src,
  alt,
  width,
  height,
  className = "",
  priority = false,
  imgClassName = "",
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
  className?: string;
  priority?: boolean;
  imgClassName?: string;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <div
      className={`relative overflow-hidden ${className}`}
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      {failed ? (
        <div
          role="img"
          aria-label={alt}
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(135deg, color-mix(in srgb, var(--brand-1) 22%, var(--bg-elev)) 0%, var(--bg-elev) 50%, color-mix(in srgb, var(--brand-2) 22%, var(--bg-elev)) 100%)",
          }}
        />
      ) : (
        <img
          src={src}
          alt={alt}
          width={width}
          height={height}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          decoding="async"
          onError={() => setFailed(true)}
          className={`absolute inset-0 h-full w-full object-cover ${imgClassName}`}
        />
      )}
    </div>
  );
}