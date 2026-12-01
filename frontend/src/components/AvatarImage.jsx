import { useEffect, useState } from 'react';
import { resolveAssetUrl } from '../utils/format';

// Renders a user's profile picture. If there is no picture, or it fails to
// load (e.g. an old file that no longer exists), the `fallback` is shown
// instead, so a broken-image icon is never displayed.
export default function AvatarImage({ src, alt = '', className = 'h-full w-full object-cover', fallback = null }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) return fallback;

  return (
    <img
      src={resolveAssetUrl(src)}
      alt={alt}
      className={className}
      onError={() => setFailed(true)}
    />
  );
}
