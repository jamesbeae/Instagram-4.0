import SystemGlyph from "../../../shared/UI/Icons/SystemGlyph";
import { faPlus } from "@fortawesome/free-solid-svg-icons";
import { useRef } from "react";
import Button from "../../../shared/UI/Button/Button";
import { acceptedMediaTypes } from "./PhotoVideoInput";

export default function AddMoreVideoPhotoInput({ onFiles, busy, accept = acceptedMediaTypes, multiple = true, label = "Add more" }: {
    onFiles: (files: FileList) => void;
    busy: boolean;
    accept?: string;
    multiple?: boolean;
    label?: string;
}) {
    const inputRef = useRef<HTMLInputElement>(null);

    return (
        <div className="flex justify-end">
            <Button className="create-post-add-media" disabled={busy} onClick={() => inputRef.current?.click()}>
                <SystemGlyph icon={faPlus} aria-hidden="true" /> {label}
            </Button>
            <input ref={inputRef} type="file" accept={accept} multiple={multiple} hidden
                onChange={event => {
                    if (event.currentTarget.files) onFiles(event.currentTarget.files);
                    event.currentTarget.value = "";
                }} />
        </div>
    );
}
