// Zocial "Z" mark: the Syne ExtraBold (800) "Z" glyph converted to a path, so no web font is loaded.
const Z_PATH = "M0 0H1060V190L332 491L324 450H1060V640H0V450L731 149L739 190H0Z";

const ZLogo = ({ height = 16, className }: { height?: number; className?: string }) => (
    <svg aria-label="Zocial" role="img" className={className} viewBox="0 0 1060 640"
        height={height} width={Math.round(height * 1060 / 640 * 10) / 10} fill="currentColor">
        <title>Zocial</title>
        <path d={Z_PATH} />
    </svg>
);

export default ZLogo;
