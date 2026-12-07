import ZocialIcon from "./ZocialIcon";

const EmojiIcon = ({ height = 13, width = 13 }: { height?: number; width?: number }) => (
    <ZocialIcon label="Emoji" size={Math.max(height, width)}>
        <path d="M12 2.7 14 4l2.4-.4 1.2 2.1 2.3.9-.2 2.5 1.2 2-1.5 2 .2 2.4-2.2 1-1 2.2-2.5-.3L12 21.7l-2-1.3-2.4.4-1.2-2.1-2.3-.9.2-2.5-1.2-2 1.5-2-.2-2.4 2.2-1 1-2.2 2.5.3z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.2"/>
        <circle cx="9" cy="10" r=".8" fill="rgb(var(--theme-accent))"/>
        <circle cx="15" cy="10" r=".8" fill="rgb(var(--theme-accent))"/>
        <path d="M8.5 13.5c.8 1.5 2 2.2 3.5 2.2s2.7-.7 3.5-2.2" stroke="rgb(var(--theme-accent))" strokeLinecap="round" strokeWidth="1.4"/>
    </ZocialIcon>
);
export default EmojiIcon;\n