import { useState, type ComponentProps } from "react";
import { faEye, faEyeSlash } from "@fortawesome/free-solid-svg-icons";
import Input from "./Input";
import SystemGlyph from "../Icons/SystemGlyph";
import "./PasswordInput.css";

type PasswordInputProps = Omit<ComponentProps<typeof Input>, "type">;

// A password field with an eye button that shows or hides what was typed.
export default function PasswordInput({ className = "", disabled, ...props }: PasswordInputProps) {
    const [visible, setVisible] = useState(false);
    return (
        <span className="password-input">
            <Input {...props} disabled={disabled} type={visible ? "text" : "password"}
                className={`${className} password-input-field`.trim()} />
            <button type="button" className="password-input-toggle" disabled={disabled}
                aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible}
                onClick={() => setVisible(current => !current)}>
                <SystemGlyph icon={visible ? faEyeSlash : faEye} aria-hidden="true" />
            </button>
        </span>
    );
}
