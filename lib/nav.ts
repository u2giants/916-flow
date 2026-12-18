export type NavGroup = { label: string; links: { href: string; label: string }[] };

/** Same navigation as the original app. */
export const NAV: NavGroup[] = [
  { label: "Overview", links: [
    { href: "/dashboard", label: "Dashboard" }, { href: "/attention", label: "Attention" },
    { href: "/reports", label: "Owner Reports" }, { href: "/overview", label: "Budget Summary" } ] },
  { label: "Explore", links: [
    { href: "/design/explore", label: "Infinite Zoom" }, { href: "/design/rooms", label: "Rooms" },
    { href: "/locations", label: "Locations" }, { href: "/drawings", label: "Drawings" },
    { href: "/documents", label: "Documents" } ] },
  { label: "Design", links: [
    { href: "/design", label: "Design Home" }, { href: "/design/choices", label: "Choices" },
    { href: "/design/selections", label: "Selections" }, { href: "/design/selection-boards", label: "Selection Boards" },
    { href: "/design/ideas", label: "Ideas & Mood Boards" }, { href: "/design/inbox", label: "Design Inbox" },
    { href: "/design/library", label: "Design Library" }, { href: "/finishes", label: "Finish Matrix" },
    { href: "/design/review", label: "Review & Sign Off" }, { href: "/design/workflow", label: "Project & Client" } ] },
  { label: "Money", links: [
    { href: "/costs", label: "Project Costs" }, { href: "/budget", label: "Budget" }, { href: "/bookkeeping", label: "Bookkeeping" },
    { href: "/payments", label: "Vendor Payments" }, { href: "/billing", label: "Contracts & Client Billing" },
    { href: "/changes", label: "Change Orders" }, { href: "/cost-catalog", label: "Cost Catalog" },
    { href: "/assemblies", label: "Assemblies & Templates" } ] },
  { label: "Build", links: [
    { href: "/site", label: "On Site" }, { href: "/scope", label: "Scope & Estimates" },
    { href: "/takeoff", label: "Takeoff" }, { href: "/schedule", label: "Schedule" },
    { href: "/field", label: "Field" }, { href: "/field/observations", label: "Observations" },
    { href: "/field/photos", label: "Site Photos" }, { href: "/procurement", label: "Procurement" },
    { href: "/vendors", label: "Vendors" }, { href: "/bids", label: "Bids & Quotes" },
    { href: "/rfqs", label: "RFQs" }, { href: "/portals", label: "External Portals" },
    { href: "/decisions", label: "Project Controls" }, { href: "/collaboration", label: "Collaboration" } ] },
  { label: "Admin", links: [
    { href: "/settings", label: "Project Settings" }, { href: "/design-system", label: "Design System" },
    { href: "/admin/users", label: "User Management" }, { href: "/audit", label: "Audit Trail" },
    { href: "/admin/health", label: "Reliability Center" }, { href: "/data", label: "Data Bridge" } ] },
];
