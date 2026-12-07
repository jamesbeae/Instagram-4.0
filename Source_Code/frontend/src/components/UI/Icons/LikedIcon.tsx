import ZocialIcon from "./ZocialIcon";

const LikedIcon = ({ height = 24, width = 24 }: { height?: number; width?: number }) => (
    <ZocialIcon label="Unlike" size={Math.max(height, width)}>
        <path d="M12 20.1 10.8 19C5.2 13.9 2.4 11.2 2.4 7.9c0-2.7 2.1-4.8 4.8-4.8 1.9 0 3.7 1 4.8 2.5 1.1-1.5 2.9-2.5 4.8-2.5 2.7 0 4.8 2.1 4.8 4.8 0 3.3-2.8 6-8.4 11.1z" fill="var(--theme-like)" stroke="var(--theme-like)" strokeLinejoin="round" strokeWidth="1.5"/>
    </ZocialIcon>
);
export default LikedIcon;
