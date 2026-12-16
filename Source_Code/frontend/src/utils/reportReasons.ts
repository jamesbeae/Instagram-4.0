// Reasons offered by the report form; the values are stored in reports.reason.
export const reportReasons = [
    { value: "SPAM", label: "Spam" },
    { value: "LUA_DAO", label: "Scam or fraud" },
    { value: "QUAY_ROI", label: "Bullying or harassment" },
    { value: "THU_GHET", label: "Hate speech" },
    { value: "BAO_LUC", label: "Violence or dangerous content" },
    { value: "NHAY_CAM", label: "Nudity or sexual content" },
    { value: "MAO_DANH", label: "Impersonation" },
    { value: "KHAC", label: "Something else" },
] as const;

export const reportReasonLabel = (reason: string) => reportReasons.find(item => item.value === reason)?.label ?? reason;
