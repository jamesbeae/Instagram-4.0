import SystemGlyph from "../../../shared/UI/Icons/SystemGlyph";
import type { IconDefinition } from "@fortawesome/fontawesome-svg-core";
import Button from "../../../shared/UI/Button/Button";

type MoreItemProps = {
    icon: IconDefinition;
    title: string;
    onClick: () => void;
    danger?: boolean;
};

export default function MoreItem({ icon, title, onClick, danger = false }: MoreItemProps) {
    return (
        <Button className={`sidebar-more-item${danger ? " sidebar-more-item-danger" : ""}`} onClick={onClick}>
            <SystemGlyph icon={icon} aria-hidden="true" />
            {title}
        </Button>
    );
}
