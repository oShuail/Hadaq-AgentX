// The app version, small (owner: Omar). It follows the release tags on main (.github/workflows/release.yml tags every
// merge): "v0.2.3" on a release, "v0.2.3+2" two commits past it. Hover shows the commit; a click opens the release.
const REPO = "https://github.com/oShuail/Hadaq-AgentX";

export const APP_VERSION = __APP_VERSION__;

export default function VersionTag({ className = "" }: { className?: string }) {
  const onRelease = /^v\d+\.\d+\.\d+$/.test(__APP_VERSION__);
  const href = onRelease ? `${REPO}/releases/tag/${__APP_VERSION__}` : __APP_COMMIT__ ? `${REPO}/commit/${__APP_COMMIT__}` : `${REPO}/releases`;
  return (
    <a
      className={`version-tag ${className}`}
      href={href}
      target="_blank"
      rel="noreferrer"
      dir="ltr"
      title={`Hadaq ${__APP_VERSION__}${__APP_COMMIT__ ? ` · commit ${__APP_COMMIT__}` : ""}`}
    >
      {__APP_VERSION__}
    </a>
  );
}
