export const FAQ_TYPES = [
  { value: "prod1", label: "유속계" },
  { value: "prod2", label: "파고계" },
];

export const faqTypeLabel = (type) =>
  FAQ_TYPES.find((item) => item.value === type)?.label || type;
