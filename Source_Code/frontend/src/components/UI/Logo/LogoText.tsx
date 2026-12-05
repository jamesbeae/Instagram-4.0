import React from "react";
import ZLogo from "./ZLogo";
type Size = "small" | "large";
const LogoText: React.FC<{
    color?: string;
    size: Size;
}> = ({ color, size }) => (
    <span style={{ color: color ?? "currentColor", display: "flex" }}>
        <ZLogo height={size === "small" ? 40 : 64} />
    </span>
);
export default LogoText;
