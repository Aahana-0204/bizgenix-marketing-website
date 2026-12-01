(() => {
  const tag = "bizgenix-crm-demo";
  if (customElements.get(tag)) return;

  const stylesheet = new URL("./demo.css", document.currentScript.src).href;
  const brandIcon = new URL(
    "/brand/bizgenix-icon.png",
    document.currentScript.src,
  ).href;
  const demoDate = new Date("2026-11-25T00:00:00Z");
  const dayMs = 86400000;
  const stages = ["New enquiry", "Contacted", "Demo booked", "Won"];
  const leadChannels = [
    [
      "Meta Lead Ads",
      "Facebook & Instagram",
      "Capture leads from Facebook and Instagram forms.",
      "blue",
      "f",
    ],
    [
      "Google Ads",
      "Lead Form Extensions",
      "Bring Google Ads lead form submissions into the CRM.",
      "orange",
      "G",
    ],
    [
      "Google Sheets",
      "Form Responses & Spreadsheets",
      "Bring spreadsheet and Google Form submissions into the CRM.",
      "green",
      "▤",
    ],
    [
      "Shopify Store",
      "Orders & Checkouts",
      "Capture sample orders and abandoned checkouts as leads.",
      "green",
      "◈",
    ],
    [
      "WooCommerce",
      "WordPress E-Commerce",
      "Capture sample orders and customer enquiries.",
      "violet",
      "W",
    ],
    [
      "IndiaMART B2B",
      "B2B Buyer Enquiries",
      "Capture sample buyer enquiries.",
      "orange",
      "ϟ",
    ],
    [
      "Justdial",
      "Local Business Enquiries",
      "Capture sample local business enquiries.",
      "red",
      "∿",
    ],
  ];
  const enquirySources = [
    "Website",
    "Referral",
    "Campaign",
    ...leadChannels.map(([name]) => name),
    "Gmail",
    "Universal Webhook",
  ];
  const sources = [...enquirySources, "Google Business", "LinkedIn"];
  const discovery = {
    google: {
      title: "Generate Leads",
      help: "Find businesses online and import leads directly into your CRM.",
      source: "Google Business",
      placeholder: 'e.g. "Real estate in Mumbai"',
      example: "Real estate in Mumbai",
      records: [
        [
          "mumbai-property-1",
          "Seabrook Property Studio",
          "Real estate agency",
          "Mumbai",
        ],
        [
          "mumbai-property-2",
          "Marigold Realty Desk",
          "Real estate consultancy",
          "Mumbai",
        ],
        [
          "ahmedabad-tech-1",
          "Juniper Network Studio",
          "IT services",
          "Ahmedabad",
        ],
      ],
    },
    linkedin: {
      title: "LinkedIn Leads",
      help: "Find professionals by role and location, then save selected leads.",
      source: "LinkedIn",
      placeholder: 'e.g. "IT Manager in Ahmedabad"',
      example: "IT Manager in Ahmedabad",
      records: [
        [
          "ahmedabad-it-1",
          "Riya Desai",
          "IT Manager · Juniper Network Studio",
          "Ahmedabad",
        ],
        [
          "ahmedabad-it-2",
          "Kabir Joshi",
          "IT Manager · Amberstack Systems",
          "Ahmedabad",
        ],
        [
          "mumbai-sales-1",
          "Tara Rao",
          "Sales Manager · Seabrook Property Studio",
          "Mumbai",
        ],
      ],
    },
  };
  const views = {
    ...discovery,
    settings: { title: "Settings", help: "" },
    productVoice: { title: "Voice Agents", help: "AI Voice Suite" },
    productChat: {
      title: "BizgenixChat",
      help: "WhatsApp performance and analytics",
    },
    bizCall: {
      title: "Bizgenix Call Management",
      help: "Click-to-call onboarding and agent management",
    },
    fasterq: {
      title: "FasterQ",
      help: "SIM Card call analytics & agent performance powered by FasterQ API",
    },
    invoices: {
      title: "Invoices & Billing",
      help: "Manage clients · create invoices · track payments",
    },
    sla: {
      title: "Service Level Agreements",
      help: "Create · share · collect e-signatures",
    },
    leaderboard: {
      title: "Leaderboard",
      help: "Recognizing excellence in attendance, sprints, and conversions.",
    },
    reports: { title: "Reports", help: "Performance, growth & team insights." },
    hrTeam: {
      title: "Team Management",
      help: "Manage access and roles by department",
    },
    hrDepartments: {
      title: "Departments",
      help: "Manage your organization's departments and custom Kanban workflows",
    },
    hrAttendance: { title: "Employee Attendance", help: "Attendance overview" },
    hrLeave: {
      title: "Leave Management",
      help: "Manage employee leave applications",
    },
    hrMonitoring: {
      title: "Live Monitoring",
      help: "Real-time employee activity and screen captures",
    },
    templates: {
      title: "Email/WhatsApp Templates",
      help: "Fully editable emails sent for leads, invoices, and SLAs.",
    },
    integrations: {
      title: "Lead Capture",
      help: "Auto-capture leads from any platform directly into your CRM.",
    },
    sprints: {
      title: "Sprints",
      help: "Plan, run, and review your team's work sprints",
    },
    kanban: {
      title: "Kanban Board",
      help: "Select a sprint to see its tasks by status.",
    },
    overview: {
      title: "Overview Dashboard",
      nav: "Dashboard",
      icon: "chart",
      help: "",
    },
    leads: {
      title: "Enquiry",
      nav: "Enquiry",
      icon: "users",
      help: "Inbound enquiries from people who contacted your business.",
    },
    followups: {
      title: "Follow-ups",
      nav: "Follow-ups",
      icon: "clock",
      help: "See who needs a call, a reply or a demo confirmation.",
    },
    calendar: {
      title: "Activity Calendar",
      help: "Sample demos and open follow-ups.",
    },
  };
  const sample = [
    {
      id: 1,
      name: "Example Textiles",
      source: "Website",
      stage: 0,
      followup: "Call about team requirements",
      done: false,
      age: 0,
    },
    {
      id: 2,
      name: "Harbor Office Supplies",
      source: "Campaign",
      stage: 0,
      followup: "",
      done: false,
      age: 12,
    },
    {
      id: 3,
      name: "Northwood Systems",
      source: "Referral",
      stage: 1,
      followup: "Send a workflow overview",
      done: false,
      age: 2,
    },
    {
      id: 4,
      name: "Meadow Packaging",
      source: "Website",
      stage: 2,
      followup: "Confirm demo agenda",
      done: false,
      age: 5,
    },
    {
      id: 5,
      name: "Pinecrest Components",
      source: "Campaign",
      stage: 3,
      followup: "",
      done: false,
      age: 18,
      amount: 50000,
      sprint: true,
      invoice: "paid",
    },
    {
      id: 6,
      name: "Elm Industrial",
      source: "Referral",
      stage: 3,
      followup: "",
      done: false,
      age: 52,
      amount: 100000,
      invoice: "outstanding",
    },
    {
      id: 7,
      name: "Harbor Process Systems",
      source: "Website",
      stage: 1,
      followup: "Review integration requirements",
      done: true,
      age: 78,
    },
  ];
  const copySample = () => sample.map((lead) => ({ ...lead }));
  const paths = {
    settings:
      '<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/><circle cx="12" cy="12" r="7"/>',
    voice:
      '<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11v1a7 7 0 0 0 14 0v-1m-7 8v3m-4 0h8"/>',
    message: '<path d="M4 4h16v12H9l-5 4V4z"/>',
    chart:
      '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 16v-4m4 4V7m4 9v-6"/>',
    users:
      '<circle cx="9" cy="7" r="3"/><path d="M2 20v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2m2-6a4 4 0 0 1 4 4v2M17 4a3 3 0 0 1 0 6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    wallet:
      '<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 9V7a2 2 0 0 1 2-2h12m4 6h-5a2 2 0 0 0 0 4h5m-5-2h.01"/>',
    sprint:
      '<path d="M12 15l-3-3c2-5 6-8 12-9-1 6-4 10-9 12ZM7 14l-3 2-1 5 5-1 2-3m-1-5-4-1 4-4m3 8 1 4 4-4"/><circle cx="16" cy="8" r="1"/>',
    alert: '<path d="M12 3 2 20h20L12 3Zm0 7v4m0 3h.01"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    tasks:
      '<rect x="5" y="5" width="14" height="16" rx="2"/><path d="M9 5V3h6v2m-6 5h6m-6 4h6m-6 4h4"/>',
    calendar:
      '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4"/>',
  };
  const icon = (name) =>
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    paths[name] +
    "</svg>";
  const option = (label, value) =>
    '<option value="' + value + '">' + label + "</option>";
  const escape = (value) =>
    value.replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[char],
    );
  const pending = (lead) => Boolean(lead.followup && !lead.done);
  const team = [
    { name: "Ananya Shah", department: "Sales" },
    { name: "Rohan Mehta", department: "CRM" },
    { name: "Mira Patel", department: "Sales" },
  ];
  const taskStates = ["To Do", "In Progress", "In Review", "Blocked", "Done"];
  const tourCompany = "Harborfield Studio";
  const tourLeadKey = "guided-tour-lead";
  const tourSteps = [
    {
      title: "Find a Lead",
      view: "google",
      target: '[name="lookup"]',
      instruction: `Search for ${tourCompany}, then select and save the sample result.`,
    },
    {
      title: "Manage the Lead",
      view: "leads",
      target: ({ lead }) => `[data-action="edit"][data-id="${lead}"]`,
      instruction: `Open ${tourCompany}, change its stage to Contacted, and save.`,
    },
    {
      title: "Track Team Work",
      view: "kanban",
      target: ({ task }) => `[name="task-status"][data-id="${task}"]`,
      instruction: "Use the task’s status menu to move it to In Progress.",
    },
    {
      title: "Review Progress",
      view: "overview",
      target: '[data-period="today"]',
      instruction:
        "Select Today to see the dashboard totals for the sample day.",
    },
  ];
  const previewViews = [
    ["overview", "Dashboard"],
    ["google", "Find a Lead"],
    ["leads", "Manage a Lead"],
    ["kanban", "Kanban"],
  ];
  const previewInterval = 5000;
  const previewQuery = "IT companies in Ahmedabad";
  const filterDiscovery = (records, query, business = false) => {
    const filler = business
      ? ["in", "at", "near", "companies"]
      : ["in", "at", "near"];
    const terms = query
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((word) => word && !filler.includes(word));
    return terms.length
      ? records.filter((record) =>
          terms.every((word) =>
            record.slice(1).join(" ").toLowerCase().includes(word),
          ),
        )
      : [];
  };
  const searchBeats = [
    [100, "aim", "query"],
    [650, "click", "query"],
    ...Array.from(previewQuery, (_, index) => [
      800 + index * 55,
      "type",
      index + 1,
    ]),
    [2380, "aim", "search"],
    [2940, "click", "search"],
    [3520, "aim", "result"],
    [4070, "click", "result"],
  ];
  const previewBeats = {
    overview: [
      [150, "aim", "today"],
      [720, "click", "today"],
      [4100, "aim", "open-search"],
      [4650, "click", "open-search"],
    ],
    google: searchBeats,
    leads: [
      [150, "aim", "contact"],
      [720, "click", "contact"],
      [1330, "aim", "contact"],
    ],
    kanban: [
      [150, "aim", "move"],
      [720, "click", "move"],
      [1330, "aim", "move"],
    ],
  };
  const workspaceTargets = {
    overview: '[data-period="today"]',
    google: '[name="lookup"]',
    leads: '[name="search"]',
    kanban: '[name="task-filter"]',
  };
  const taskPriorities = ["Low", "Medium", "High"];
  const taskTypes = ["Epic", "Task", "Bug", "Subtask"];
  const departments = ["Sales", "CRM"];
  const getAssignees = (task) =>
    task?.assignees ?? (task?.assignee == null ? [] : [task.assignee]);
  const taskFields = {
    assignee: "Assignee",
    priority: "Priority",
    type: "Type",
  };
  const sprintStates = ["Planning", "Active", "Completed"];
  const workDate = new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const initialWork = () => ({
    sprints: [
      {
        id: 1,
        title: "CRM onboarding",
        department: "Sales",
        code: "CRM01",
        goal: "Prepare the first rollout",
        start: "2026-11-25",
        end: "2026-12-04",
        state: "Active",
        team: [0, 1],
      },
      {
        id: 2,
        title: "Sales follow-up setup",
        department: "CRM",
        code: "SALES01",
        goal: "",
        start: "2026-12-07",
        end: "2026-12-11",
        state: "Planning",
        team: [2],
      },
    ],
    tasks: [
      {
        id: 1,
        sprint: 1,
        title: "Review onboarding requirements",
        state: "In Progress",
        assignee: 0,
        priority: "High",
        type: "Task",
      },
      {
        id: 2,
        sprint: 1,
        title: "Prepare implementation checklist",
        state: "To Do",
        assignee: 1,
        priority: "Medium",
        type: "Subtask",
      },
      { id: 3, sprint: 1, title: "Confirm kickoff agenda", state: "Done" },
      { id: 4, sprint: 2, title: "Review follow-up templates", state: "To Do" },
      { id: 5, sprint: 0, title: "Draft handover notes", state: "To Do" },
    ],
    sprint: 1,
    nextSprint: 3,
    nextTask: 6,
    tab: "all",
    query: "",
    filters: { text: "", assignee: "", priority: "", type: "" },
    sequence: true,
    fields: { assignee: true, priority: true, type: true },
  });
  const calls = [
    { age: 0, minutes: 4, interested: true },
    { age: 2, minutes: 2, interested: false },
    { age: 5, minutes: 6, interested: true },
    { age: 12, minutes: 0, interested: false },
  ];
  const revenue = (lead) => (lead.stage === 3 ? (lead.amount ?? 0) : 0);
  const inr = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  });
  const catalogPrice = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  const shortDate = new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const monthName = new Intl.DateTimeFormat("en-IN", {
    month: "short",
    timeZone: "UTC",
  });
  const dateFor = (age) => new Date(demoDate.getTime() - age * dayMs);
  const dateValue = (date) => date.toISOString().slice(0, 10);
  const firstOfMonth = (offset = 0) =>
    new Date(
      Date.UTC(demoDate.getUTCFullYear(), demoDate.getUTCMonth() - offset, 1),
    );
  const periods = {
    today: "Today",
    month: "This month",
    year: "This year",
    custom: "Custom",
  };
  const metric = ([symbol, label, value, note, detail, color]) => `
    <article class="metric" data-color="${color}">
      <div class="metric-label"><span class="metric-icon">${icon(symbol)}</span>${label}</div>
      <div class="metric-value"><strong>${value}</strong><i aria-hidden="true"></i></div>
      <div class="metric-foot"><span>${note}</span><span>${detail}</span></div>
    </article>`;

  const templateStart = () => [
    {
      group: "Invoice",
      title: "Invoice — Send",
      subject: "Your invoice is ready",
      body: "Hello, your invoice is ready to review.",
    },
    {
      group: "SLA",
      title: "SLA — Signing Request",
      subject: "Please review your SLA",
      body: "Hello, please review and sign the agreement.",
    },
    {
      group: "SLA",
      title: "SLA — Fully Signed Confirmation",
      subject: "Your SLA is fully signed",
      body: "Hello, your signed agreement is ready.",
    },
    {
      group: "Payment",
      title: "Payment — Send Link",
      subject: "Your payment link",
      body: "Hello, you can use the payment link to complete your payment.",
    },
  ];
  const initialConnectivity = () => ({
    channels: {},
    mailbox: null,
    mailMode: "Gmail",
    automation: "Off",
    templates: templateStart(),
    search: "",
    tokenVersion: 1,
  });

  const hrViews = [
    "hrTeam",
    "hrDepartments",
    "hrAttendance",
    "hrLeave",
    "hrMonitoring",
  ];
  const initialHr = () => ({
    employees: [
      {
        id: 1,
        name: "Ananya Shah",
        department: 1,
        role: "Employee",
        active: true,
      },
      {
        id: 2,
        name: "Rohan Mehta",
        department: 0,
        role: "Employee",
        active: true,
      },
      {
        id: 3,
        name: "Mira Patel",
        department: 1,
        role: "Employee",
        active: true,
      },
      {
        id: 4,
        name: "Ishaan Rao",
        department: 0,
        role: "Employee",
        active: true,
      },
      {
        id: 5,
        name: "Kavya Das",
        department: 0,
        role: "Employee",
        active: true,
      },
      {
        id: 6,
        name: "Demo Admin",
        department: 0,
        role: "Super Admin",
        active: true,
      },
    ],
    departments: [{ id: 1, name: "Sales" }],
    leaves: [
      {
        id: 1,
        employee: 3,
        date: "2026-11-27",
        status: "Pending",
        type: "Casual Leave",
      },
      {
        id: 2,
        employee: 2,
        date: "2026-11-23",
        status: "Approved",
        type: "Casual Leave",
      },
    ],
    holidays: [],
    nextEmployee: 7,
    nextDepartment: 2,
    query: {},
    teamDepartment: "all",
    employee: {},
    monitoringDepartment: "all",
    period: "Today",
    from: "2026-11-25",
    to: "2026-11-25",
    monitoringDate: "2026-11-25",
    holidayYear: 2026,
    leaveFilter: "All Logs",
    monitorTab: "Live View",
  });

  const reportTabs = {
    sales: "Sales & C2C Performance",
    leads: "Lead Analytics",
    departments: "Department Analytics",
    voice: "AI Voice Analytics",
    employees: "Employee Report",
    security: "Security & Logins",
  };
  const reportPeriods = {
    today: "Today",
    month: "This Month",
    year: "This Year",
    custom: "Custom",
  };
  const longMonth = new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const initialAnalytics = () => ({
    month: 0,
    department: "all",
    search: "",
    tab: "sales",
    period: "month",
    from: dateValue(firstOfMonth()),
    to: dateValue(demoDate),
  });

  const initialAccounts = () => ({
    company: {
      name: "Bizgenix Demo",
      gstin: "",
      bank: "",
      account: "",
      ifsc: "",
    },
    invoices: [],
    slas: [],
    templates: [],
    signature: "",
    signatureMode: "draw",
    nextInvoice: 1,
    nextSla: 1,
    invoiceTab: "Clients",
    consolidated: false,
    search: "",
  });
  const billMoney = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const billFormat = (minor) => billMoney.format(minor / 100);
  const signatureMime = ["image/png", "image/jpeg"];

  const voiceTabs = [
    "Overview",
    "Phone Numbers",
    "Assistants",
    "Call Logs",
    "Bulk Campaigns",
  ];
  const chatTabs = [
    "Overview",
    "Inbox",
    "Assistants",
    "Templates",
    "Flow Templates",
    "WA Campaigns",
    "Products & Catalog",
    "Orders",
    "Forms",
    "Tools",
    "WA Settings",
  ];
  const initialProducts = () => ({
    voiceTab: "Overview",
    chatTab: "Overview",
    voiceAssistants: [
      {
        name: "Demo Lead Qualification",
        purpose: "Qualify sample enquiries",
        active: true,
      },
    ],
    chatAssistants: [],
    numbers: [
      {
        label: "Demo inbound number",
        number: "Sample line 01",
        assistant: "Demo Lead Qualification",
      },
    ],
    calls: [
      {
        assistant: "Demo Lead Qualification",
        label: "Sample inbound call",
        outcome: "Demo completed",
      },
    ],
    voiceCampaigns: [],
    chatCampaigns: [],
    chatSetup: false,
    conversation: null,
    messages: 0,
    templates: [
      {
        name: "Welcome message",
        body: "Thanks for getting in touch. How can we help?",
      },
    ],
    catalog: [{ name: "CRM Onboarding", status: "Sample product" }],
  });

  const settingsTabs = [
    ["Customize Sidebar", "chart"],
    ["Data Export", "tasks"],
    ["Role Permissions", "users"],
    ["Product Enquiry", "message"],
    ["Leaderboard Points", "sprint"],
    ["Work Timing", "clock"],
    ["Calls", "clock"],
    ["Call AI", "voice"],
    ["Audit Logs", "check"],
    ["Google Calendar Monitor", "calendar"],
    ["Payment Gateways", "wallet"],
    ["Active Sessions", "users"],
  ];
  const sidebarStorageKey = "bizgenix-demo-hidden-sidebar-views";
  const scoringRoles = [
    "Employee",
    "Team Lead",
    "Admin",
    "Super Admin",
    "Receptionist",
    "Receptionist TL",
    "Sales",
    "Sales TL",
  ];
  const paymentProviders = ["Razorpay", "Cashfree", "Stripe", "PhonePe"];
  const timingModes = [
    "Whole organisation",
    "Per department",
    "Per department & role",
    "Per employee",
  ];
  const initialAdmin = () => ({
    catalog: [],
    nextProduct: 1,
    permissions: {},
    roles: ["Super Admin", "Admin", "Sales Executive", "HR"],
    roleMode: "Roles",
    role: "Super Admin",
    scope: "",
    exemptions: [],
    scoring: {
      present: 10,
      punctual: 5,
      cutoff: "10:00",
      penalty: 0,
      sprint: 50,
      sprintBonus: 25,
      story: 0,
      conversion: 30,
      revenue: 1,
      talk: 10,
      meeting: 20,
      sprintEnabled: true,
      callsEnabled: true,
      meetingEnabled: true,
      roles: ["Employee", "Receptionist", "Sales"],
    },
    timing: {
      mode: 0,
      scope: "",
      shifts: {},
      away: 5,
      idle: 15,
      reminder: 20,
      countIdle: false,
    },
    callSettings: { mode: "Click-to-call", routing: "Assigned agent" },
    parameters: [
      [
        "sentiment",
        "How positively the customer came across overall.",
        0,
        10,
        20,
      ],
      ["tone", "How the customer spoke to the rep.", 0, 8, 15],
      ["urgency", "How soon the customer wants to move ahead.", 0, 10, 20],
      ["emotion", "The customer's emotional state during the call.", 0, 8, 15],
      ["category", "What the call was actually about.", 0, 15, 30],
    ],
    audit: [
      ["System", "STATUS AUTO UPDATE", "Workspace"],
      ["Demo Admin", "LEAD CREATED", "Sample enquiry"],
      ["Sample agent", "FOLLOWUP SCHEDULED", "Sample enquiry"],
    ],
    auditFilter: "",
    gateways: { webhook: "", enabled: [] },
    sessionSearch: "",
    sessionDate: "",
    sessionPage: 0,
    sessions: Array.from({ length: 12 }, (_, id) => ({
      id,
      name: id % 3 === 0 ? "Sample Agent" : "Demo Admin",
      email: id % 3 === 0 ? "agent@example.test" : "admin@example.test",
      device: id % 2 === 0 ? "Mac" : "Windows PC",
      day: id < 9 ? "2026-11-25" : "2026-11-24",
    })),
  });
  const shiftFields = [
    ["start", "Office start", "10:00", "time"],
    ["end", "Office end", "19:00", "time"],
    ["required", "Required hrs / day", 8],
    ["half", "Half-day threshold (hrs)", 4],
    ["weekday", "Check-in grace (weekday, min)", 80],
    ["sunday", "Check-in grace (Sunday, min)", 150],
    ["buffer", "Auto-checkout buffer (min)", 30],
    ["checkout", "Hard checkout time", "23:30", "time"],
    ["break", "Overall break / day (min)", 0],
    ["offline", "Max continuous offline duration (min)", 60],
  ];
  const adminField = (name, label, value, type = "number") =>
    `<label>${label}<input class="field" type="${type}" name="${name}" value="${escape(String(value))}" ${type === "number" ? 'min="0" step="any"' : ""} required></label>`;
  const adminSwitch = (name, label, checked, value = "on") =>
    `<label class="settings-option"><span>${escape(label)}</span><input type="checkbox" role="switch" name="${name}" value="${escape(value)}" ${checked ? "checked" : ""}></label>`;

  class BizgenixCrmDemo extends HTMLElement {
    leads = copySample();
    view = "overview";
    period = "month";
    from = dateValue(firstOfMonth());
    to = dateValue(demoDate);
    monthRange = 6;
    query = "";
    searches = {};
    nextId = 8;
    editing = null;
    work = initialWork();
    connectivity = initialConnectivity();
    hr = initialHr();
    analytics = initialAnalytics();
    accounts = initialAccounts();
    telephony = { activated: false, fasterq: false, extensions: [], logs: [] };
    products = initialProducts();
    settingsTab = 0;
    admin = initialAdmin();
    hiddenSidebar = new Set();
    draggedTask = null;
    tourIndex = null;
    tourSample = null;
    tourCompleted = false;
    tourLayout = null;
    mode = "standalone";
    previewIndex = 0;
    previewPlaying = null;
    previewNextView = null;
    previewLeadName = null;
    previewVisible = false;
    previewTimer = null;
    previewElapsed = 0;
    previewStartedAt = null;
    previewBeat = 0;
    previewReduced = false;
    previewObserver = null;
    previewListeners = null;

    connectedCallback() {
      if (this.shadowRoot) {
        if (this.mode === "preview") this.observePreview();
        if (this.tourIndex !== null) this.observeTourLayout();
        return;
      }
      const embedded = this.hasAttribute("data-guided-tour");
      if (embedded) this.mode = "preview";
      const root = this.attachShadow({ mode: "open" });
      root.innerHTML = `
        <link rel="stylesheet" href="${stylesheet}">
        ${
          embedded
            ? `
          <section class="landing-preview" aria-label="CRM preview">
            <div class="preview-toolbar">
              <div class="preview-entry">
                <button class="primary" type="button" data-tour-action="start">Start Demo</button>
                <button type="button" data-tour-action="explore">Explore CRM</button>
              </div>
              <button class="preview-playback" type="button" data-preview-toggle></button>
            </div>
            <div class="preview-scene"></div>
          </section>
          <section class="tour-panel" aria-labelledby="tour-title" hidden>
            <div class="tour-heading">
              <span class="tour-counter"></span>
              <div class="tour-links">
                <button type="button" data-tour-action="restart">Restart</button>
                <button type="button" data-tour-action="skip">Skip Tour</button>
              </div>
            </div>
            <h2 id="tour-title" tabindex="-1"></h2>
            <p id="tour-instruction"></p>
            <div class="tour-navigation">
              <button type="button" data-tour-action="target">Go to control</button>
              <div class="tour-arrows">
                <button type="button" data-tour-action="back" aria-label="Back"><span aria-hidden="true">←</span></button>
                <button type="button" data-tour-action="next" aria-label="Next"><span aria-hidden="true">→</span></button>
              </div>
            </div>
            <div class="tour-finish" hidden>
              <button class="primary" type="button" data-tour-action="explore">Explore CRM</button>
              <slot name="tour-booking"></slot>
            </div>
          </section>
        `
            : ""
        }
        <section class="frame" aria-label="Bizgenix CRM interactive demo" ${embedded ? "hidden" : ""}>
          <aside class="rail">
            <div class="brand"><img src="${brandIcon}" alt="" width="28" height="28"> <span>BIZGENIX AI</span></div>
            <nav class="nav" aria-label="Demo views">
              <button type="button" data-view="overview">${icon("chart")}Dashboard</button>
              <div class="nav-group"><span>Sales</span>
                <button type="button" data-view="google">${icon("sprint")}Generate Leads</button>
                <button type="button" data-view="linkedin">${icon("users")}LinkedIn Leads</button>
                <button type="button" data-view="leads">${icon("users")}Enquiry</button>
              </div>
              <div class="nav-group"><span>Work Management</span>
                <button type="button" data-view="kanban">${icon("tasks")}Kanban Board</button>
                <button type="button" data-view="sprints">${icon("sprint")}Sprint</button>
              </div>
              <div class="nav-group"><span>Connectivity</span>
                <button type="button" data-view="templates">${icon("tasks")}Email/WhatsApp Templates</button>
                <button type="button" data-view="integrations">${icon("sprint")}Integrations</button>
              </div>
              <div class="nav-group hr-nav"><span>HRMS</span>
                <button type="button" data-view="hrTeam">${icon("users")}Team</button>
                <button type="button" data-view="hrDepartments">${icon("tasks")}Departments</button>
                <button type="button" data-view="hrAttendance">${icon("clock")}Attendance</button>
                <button type="button" data-view="hrLeave">${icon("calendar")}Leave</button>
                <button type="button" data-view="hrMonitoring">${icon("chart")}Monitoring</button>
              </div>
              <div class="nav-group"><span>Analytics</span>
                <button type="button" data-view="leaderboard">${icon("sprint")}Leaderboard</button>
                <button type="button" data-view="reports">${icon("chart")}Reports</button>
              </div>
              <div class="nav-group"><span>Accountants</span>
                <button type="button" data-view="invoices">${icon("wallet")}Invoice &amp; Billing</button>
                <button type="button" data-view="sla">${icon("tasks")}SLA</button>
              </div>
              <div class="nav-group"><span>Telephony Management</span>
                <button type="button" data-view="bizCall">${icon("clock")}Bizgenix Call</button>
                <button type="button" data-view="fasterq">${icon("sprint")}FasterQ</button>
              </div>
              <div class="nav-group"><span>BIZGENIX_PRODUCT</span>
                <button type="button" data-view="productVoice">${icon("voice")}BizgenixVoice</button>
                <button type="button" data-view="productChat">${icon("message")}BizgenixChat</button>
              </div>
            </nav>
            <button type="button" class="rail-settings" data-view="settings">${icon("settings")} Settings</button>
            <div class="rail-profile"><span class="avatar" aria-hidden="true">D</span><span>Demo workspace<small>Sample account</small></span></div>
          </aside>
          <div class="workspace">
            <div class="top">
              <span class="workspace-date">${icon("calendar")} Wednesday, 25 Nov 2026</span>
              <div class="top-actions"><span class="sample">Sample data</span><button type="button" class="reset" data-action="reset">Reset demo</button><span class="avatar" aria-hidden="true">D</span></div>
            </div>
            <nav class="workspace-navigation" aria-label="CRM quick navigation">
              ${embedded ? '<button type="button" data-tour-action="start">Start guided tour</button>' : ""}
              <div class="tour-arrows">
                <button type="button" data-workspace-step="-1" aria-label="Back"><span aria-hidden="true">←</span></button>
                <button type="button" data-workspace-step="1" aria-label="Next"><span aria-hidden="true">→</span></button>
              </div>
            </nav>
            <div class="dashboard-switch" aria-label="Dashboard view">
              <button type="button" data-view="overview">${icon("chart")} Overview Dashboard</button>
              <button type="button" data-view="calendar">${icon("calendar")} Activity Calendar</button>
              <button type="button" data-view="followups">${icon("clock")} Follow-ups</button>
            </div>
            <div class="heading">
              <div><h2></h2><p class="subtle"></p></div>
              <button type="button" class="primary" data-action="add">+ New lead</button>
            </div>
            <div class="content"></div>
            <p class="helper" role="status"></p>
          </div>
        </section>
        <dialog aria-labelledby="demo-editor-title">
          <form>
            <h3 id="demo-editor-title"></h3>
            <label>Sample company <input class="field" name="company" maxlength="60" required autofocus></label>
            <label>Source <select class="field" name="source">${enquirySources.map((source) => option(source, source)).join("")}</select></label>
            <label>Stage <select class="field" name="stage">${stages.map(option).join("")}</select></label>
            <label>Product Enquiry <select class="field" name="lead-product"></select></label>
            <label>Sample deal value (₹) <input class="field" name="amount" type="number" min="0" max="10000000" step=".01" placeholder="0"></label>
            <label>Follow-up (optional) <input class="field" name="followup" maxlength="80" placeholder="e.g. Confirm demo time"></label>
            <div class="actions">
              <button type="button" data-action="cancel">Cancel</button>
              <button type="submit" class="primary">Save lead</button>
            </div>
          </form>
        </dialog>
        <dialog class="work-dialog" aria-labelledby="work-dialog-title"></dialog>
        <dialog class="connect-dialog" aria-labelledby="connect-dialog-title"></dialog>
        <dialog class="hr-dialog" aria-labelledby="hr-dialog-title"></dialog>
        <dialog class="account-dialog" aria-labelledby="account-dialog-title"></dialog>
        <dialog class="phone-dialog" aria-labelledby="phone-dialog-title"></dialog>
        <dialog class="product-dialog" aria-labelledby="product-dialog-title"></dialog>
        <dialog class="admin-dialog" aria-labelledby="admin-dialog-title"></dialog>`;
      root.addEventListener("click", (event) => this.click(event));
      root.addEventListener("keydown", (event) => {
        if (this.tourIndex === null || root.querySelector("dialog[open]"))
          return;
        const onPanel = event.target.closest(".tour-panel");
        const atTarget = event.target.matches("[data-tour-target]");
        if (event.key === "Escape" && (onPanel || atTarget)) {
          event.preventDefault();
          this.closeTour();
        }
        if (onPanel && ["ArrowLeft", "ArrowRight"].includes(event.key)) {
          event.preventDefault();
          this.tourAction(event.key === "ArrowLeft" ? "back" : "next");
        }
      });
      root.addEventListener("input", (event) => {
        if (event.target.name === "session-search") {
          this.admin.sessionSearch = event.target.value;
          this.admin.sessionPage = 0;
          this.renderSessionHistory();
        }
        if (event.target.closest('[data-admin-form="call-ai"]'))
          this.updateCallTotal(event.target.form);
        if (event.target.name === "extension")
          event.target.setCustomValidity("");
        if (event.target.closest(".invoice-editor"))
          this.updateInvoiceSummary(event.target.form);
        if (event.target.name === "sla-search") {
          this.accounts.search = event.target.value;
          this.renderSlaRecords();
        }
        if (event.target.name === "invoice-number")
          event.target.setCustomValidity("");
        if (
          ["template-file", "invoice-signature", "payment-amount"].includes(
            event.target.name,
          )
        )
          event.target.setCustomValidity("");
        if (event.target.name === "ranking-search") {
          this.analytics.search = event.target.value;
          this.renderRankings();
        }
        if (event.target.name === "hr-search") {
          this.hr.query[this.view] = event.target.value;
          this.renderHrResults();
        }
        if (event.target.name === "holiday-date")
          event.target.setCustomValidity("");
        if (event.target.name === "channel-search") {
          this.connectivity.search = event.target.value;
          this.renderChannels();
        }
        if (event.target.name === "company") event.target.setCustomValidity("");
        if (event.target.name === "search") {
          this.query = event.target.value;
          this.renderBoard();
        }
        if (event.target.name === "sprint-search") {
          this.work.query = event.target.value;
          this.renderSprintList();
        }
        if (event.target.name === "task-filter") {
          this.work.filters.text = event.target.value.trim().toLowerCase();
          this.renderTaskBoard();
        }
        if (event.target.closest(".work-form")) {
          const form = event.target.form;
          form.elements.workTitle?.setCustomValidity("");
          form.elements.end?.setCustomValidity("");
        }
      });
      root.addEventListener("change", (event) => {
        const { name, value } = event.target;
        if (name === "lead-product") {
          const product = this.admin.catalog.find(
            (item) => item.id === Number(value),
          );
          if (product) event.target.form.elements.amount.value = product.price;
        }
        if (name.startsWith("admin-") || name === "session-date")
          this.changeAdminControl(name, value);
        if (name === "agent" && event.target.form?.dataset.kind === "extension")
          event.target.form.elements.extension.setCustomValidity("");
        if (name === "invoice-type") {
          const code = event.target.form.elements["invoice-number"];
          const next = this.invoiceNumber(value);
          if (code.value === code.dataset.auto) code.value = next;
          code.dataset.auto = next;
          this.updateInvoiceSummary(event.target.form);
          return;
        }
        if (name === "account-file") {
          this.setAccountSignature(event.target);
          return;
        }
        const analyticsDate = event.target.dataset.analyticsDate;
        if (analyticsDate && value) {
          this.analytics[analyticsDate] = value;
          if (this.analytics.from > this.analytics.to)
            this.analytics[analyticsDate === "from" ? "to" : "from"] = value;
          for (const edge of ["from", "to"])
            root.querySelector('[data-analytics-date="' + edge + '"]').value =
              this.analytics[edge];
          this.renderReportResults();
          return;
        }
        const filter = event.target.dataset.hrFilter;
        if (filter) {
          if (filter === "employee") this.hr.employee[this.view] = value;
          else
            this.hr[filter] = filter === "holidayYear" ? Number(value) : value;
          this.renderHrResults();
          return;
        }
        const taskEditor = event.target.closest(".task-editor");
        if (taskEditor && ["sprint", "assignee"].includes(name)) {
          this.updateTaskFields(taskEditor);
          return;
        }
        if (name === "board-sprint") {
          this.work.sprint = Number(value);
          this.work.filters = {
            text: "",
            assignee: "",
            priority: "",
            type: "",
          };
          this.render();
          root.querySelector('[name="board-sprint"]').focus();
          return;
        }
        if (event.target.dataset.filter) {
          this.work.filters[event.target.dataset.filter] = value;
          this.renderTaskBoard();
          return;
        }
        if (name === "task-status") {
          const id = Number(event.target.dataset.id);
          const guided = event.target.hasAttribute("data-tour-target");
          if (!this.moveTask(id, value)) return;
          root
            .querySelector('[name="task-status"][data-id="' + id + '"]')
            ?.focus({ preventScroll: guided });
          if (guided) this.revealTourTarget();
          return;
        }
        if (name === "result") {
          this.updateSelection();
          return;
        }
        if (
          !["from", "to"].includes(name) ||
          !value ||
          value > dateValue(demoDate)
        )
          return;
        this[name] = value;
        if (this.from > this.to) this[name === "from" ? "to" : "from"] = value;
        root.querySelector('[name="from"]').value = this.from;
        root.querySelector('[name="to"]').value = this.to;
        this.renderOverview();
      });
      root
        .querySelector("form")
        .addEventListener("submit", (event) => this.save(event));
      root.addEventListener("submit", (event) => {
        if (event.target.matches(".discovery-search"))
          this.searchDiscovery(event);
        if (event.target.matches(".work-form")) this.saveWork(event);
        if (event.target.matches(".connect-form")) this.saveConnectivity(event);
        if (event.target.matches(".hr-form")) this.saveHr(event);
        if (event.target.matches(".account-form")) this.saveAccounts(event);
        if (event.target.matches(".phone-form")) this.savePhone(event);
        if (event.target.matches(".product-form")) this.saveProduct(event);
      });
      root.addEventListener("dragstart", (event) => {
        const card = event.target.closest("[data-drag-task]");
        if (!card || !event.dataTransfer) return;
        this.draggedTask = Number(card.dataset.dragTask);
        event.dataTransfer.setData(
          "application/x-bizgenix-task",
          String(this.draggedTask),
        );
        event.dataTransfer.effectAllowed = "move";
      });
      root.addEventListener("dragover", (event) => {
        const lane = event.target.closest("[data-task-lane]");
        if (this.draggedTask === null || !lane || !event.dataTransfer) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        root.querySelector(".drop-active")?.classList.remove("drop-active");
        lane.classList.add("drop-active");
      });
      root.addEventListener("dragleave", (event) => {
        const lane = event.target.closest("[data-task-lane]");
        if (lane && !lane.contains(event.relatedTarget))
          lane.classList.remove("drop-active");
      });
      root.addEventListener("drop", (event) => {
        const lane = event.target.closest("[data-task-lane]");
        if (this.draggedTask === null || !lane) return;
        event.preventDefault();
        lane.classList.remove("drop-active");
        this.moveTask(this.draggedTask, lane.dataset.taskLane);
        this.draggedTask = null;
      });
      root.addEventListener("dragend", () => {
        this.draggedTask = null;
        root.querySelector(".drop-active")?.classList.remove("drop-active");
      });
      try {
        const hidden = JSON.parse(localStorage.getItem(sidebarStorageKey));
        if (Array.isArray(hidden)) this.hiddenSidebar = new Set(hidden);
      } catch {
        // The demo can also run in a frame with browser storage blocked.
      }
      if (embedded) {
        this.observePreview();
        this.renderPreview();
      } else {
        this.render();
      }
    }

    disconnectedCallback() {
      this.stopPreviewObserver();
      this.stopTourLayout();
    }

    observePreview() {
      const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
      const listeners = new AbortController();
      this.previewListeners = listeners;
      this.previewReduced = motion.matches;
      this.previewPlaying ??= !motion.matches;
      this.updatePlaybackButton();
      motion.addEventListener(
        "change",
        ({ matches }) => {
          this.pausePreviewClock();
          this.previewReduced = matches;
          if (matches) this.previewPlaying = false;
          this.previewElapsed = 0;
          this.renderPreview();
          this.updatePlaybackButton();
          this.syncPreviewPlayback();
        },
        { signal: listeners.signal },
      );
      document.addEventListener(
        "visibilitychange",
        () => this.syncPreviewPlayback(),
        {
          signal: listeners.signal,
        },
      );
      this.previewObserver = new IntersectionObserver(
        ([entry]) => {
          this.previewVisible = entry.intersectionRatio >= 0.25;
          this.syncPreviewPlayback();
        },
        { threshold: 0.25 },
      );
      this.previewObserver.observe(
        this.shadowRoot.querySelector(".landing-preview"),
      );
    }

    syncPreviewPlayback() {
      this.pausePreviewClock();
      const running =
        this.mode === "preview" &&
        this.previewPlaying &&
        this.previewVisible &&
        !document.hidden;
      this.publishPreviewPlayback(Boolean(running));
      this.shadowRoot
        .querySelector(".preview-scene")
        ?.getAnimations({ subtree: true })
        .forEach((animation) =>
          running ? animation.play() : animation.pause(),
        );
      if (running) this.schedulePreviewBeat();
    }

    pausePreviewClock() {
      clearTimeout(this.previewTimer);
      this.previewTimer = null;
      if (this.previewStartedAt !== null) {
        this.previewElapsed += performance.now() - this.previewStartedAt;
        this.previewStartedAt = null;
      }
    }

    schedulePreviewBeat() {
      const beats = this.previewReduced
        ? []
        : previewBeats[previewViews[this.previewIndex][0]];
      const next = beats[this.previewBeat];
      const at = next?.[0] ?? previewInterval;
      this.previewStartedAt = performance.now();
      this.previewTimer = setTimeout(
        () => {
          this.pausePreviewClock();
          this.previewElapsed = Math.max(this.previewElapsed, at);
          if (!next) {
            this.previewElapsed = 0;
            this.previewIndex =
              this.previewNextView ??
              (this.previewIndex + 1) % previewViews.length;
            this.previewNextView = null;
            this.renderPreview();
          } else {
            const [, action, target] = next;
            this.previewBeat++;
            if (action === "type") {
              this.previewControl("query").value = previewQuery.slice(
                0,
                target,
              );
            } else if (action === "aim") {
              this.aimPreview(target);
            } else {
              this.clickPreview(target);
            }
          }
          this.schedulePreviewBeat();
        },
        Math.max(0, at - this.previewElapsed),
      );
    }

    stopPreviewObserver() {
      this.pausePreviewClock();
      this.publishPreviewPlayback(false);
      this.shadowRoot
        .querySelector(".preview-scene")
        ?.getAnimations({ subtree: true })
        .forEach((animation) => animation.cancel());
      this.previewObserver?.disconnect();
      this.previewObserver = null;
      this.previewListeners?.abort();
      this.previewListeners = null;
      this.previewVisible = false;
    }

    publishPreviewPlayback(playing) {
      if (this.hasAttribute("data-preview-playing") === playing) return;
      this.toggleAttribute("data-preview-playing", playing);
      window.dispatchEvent(new Event("bizgenix-preview-playback"));
    }

    updatePlaybackButton() {
      const control = this.shadowRoot.querySelector("[data-preview-toggle]");
      const label = this.previewPlaying ? "Pause" : "Play";
      control.textContent = label;
      control.setAttribute("aria-label", label + " preview");
    }

    renderPreview() {
      const [view, title] = previewViews[this.previewIndex];
      const scene = this.shadowRoot.querySelector(".preview-scene");
      this.previewBeat = 0;
      // Preview scenes read immutable fixtures rather than the visitor's workspace.
      let content;
      if (view === "overview") {
        this.previewLeadName = null;
        content = `<div class="preview-actions">
          <button type="button" tabindex="-1" data-preview-control="today" aria-pressed="false">Today</button>
          <button class="primary" type="button" tabindex="-1" data-preview-control="open-search">Find a Lead</button>
        </div>
          <div class="preview-metrics"></div>`;
      } else if (view === "google") {
        content = `<form class="preview-query">
          <input type="text" role="searchbox" aria-label="Search sample businesses" placeholder="Search businesses" tabindex="-1" readonly data-preview-control="query">
          <button class="primary" type="submit" tabindex="-1" data-preview-control="search">Search</button>
        </form>
        <ul class="preview-results"><li>Sample search results appear here.</li></ul>`;
      } else if (view === "leads") {
        const name =
          this.previewLeadName ?? sample.find(({ stage }) => stage === 0).name;
        content = `<div class="preview-pipeline" role="group" aria-label="Lead pipeline">
          <div data-preview-stage="new"><strong>${stages[0]}</strong>
            <div class="preview-card">
              <span>${escape(name)}</span>
              <button type="button" tabindex="-1" data-preview-control="contact">Mark contacted</button>
            </div>
          </div>
          <div data-preview-stage="contacted"><strong>${stages[1]}</strong></div>
        </div>`;
      } else {
        const { tasks } = initialWork();
        const task = tasks.find(
          ({ state, sprint }) => state === "To Do" && sprint === 1,
        );
        content = `<div class="preview-kanban">${taskStates
          .slice(0, 2)
          .map((state) => {
            return `<div data-preview-lane="${state}"><strong>${state}</strong>
              ${
                state === "To Do"
                  ? `<div class="preview-card">
                <span>${escape(task.title)}</span>
                <button type="button" tabindex="-1" data-preview-control="move">Start task</button>
              </div>`
                  : ""
              }
            </div>`;
          })
          .join("")}</div>`;
      }
      scene.innerHTML = `
        <div class="preview-camera">
          <div class="preview-feature">
            <div class="preview-heading"><h2>${title}</h2><span class="sample">Sample data</span></div>
            ${content}
          </div>
          <span class="preview-ripple" aria-hidden="true"></span>
          <span class="preview-cursor" aria-hidden="true" hidden>
            <svg viewBox="0 0 24 26"><path d="M3 2v19l5-5 3 7 4-2-3-7h7z" fill="white" stroke="#173b2c" stroke-width="1.7" stroke-linejoin="round"/></svg>
          </span>
        </div>`;
      if (view === "overview") {
        this.renderPreviewTotals(sample);
        this.previewControl("open-search").addEventListener("click", () => {
          this.previewNextView = previewViews.findIndex(
            ([name]) => name === "google",
          );
        });
        this.previewControl("today").addEventListener("click", (event) => {
          event.currentTarget.setAttribute("aria-pressed", "true");
          this.renderPreviewTotals(sample.filter(({ age }) => age === 0));
        });
      } else if (view === "google") {
        scene.querySelector("form").addEventListener("submit", (event) => {
          event.preventDefault();
          const records = filterDiscovery(
            discovery.google.records,
            this.previewControl("query").value,
            true,
          );
          scene.querySelector(".preview-results").innerHTML =
            records
              .map(
                ([, name, detail, city], index) =>
                  `<li><button type="button" tabindex="-1" ${index === 0 ? 'data-preview-control="result"' : ""} aria-pressed="false">
                    <strong>${escape(name)}</strong><span>${escape(detail)} · ${escape(city)}</span>
                  </button></li>`,
              )
              .join("") || "<li>No matching sample companies.</li>";
          this.previewControl("result")?.addEventListener("click", (event) => {
            const result = event.currentTarget;
            this.previewLeadName = result.querySelector("strong").textContent;
            result.setAttribute("aria-pressed", "true");
          });
        });
      } else if (view === "leads") {
        this.previewControl("contact").addEventListener("click", (event) => {
          const control = event.currentTarget;
          scene
            .querySelector('[data-preview-stage="contacted"]')
            .append(control.closest(".preview-card"));
          control.textContent = "Contacted";
        });
      } else {
        this.previewControl("move").addEventListener("click", (event) => {
          const control = event.currentTarget;
          scene
            .querySelector('[data-preview-lane="In Progress"]')
            .append(control.closest(".preview-card"));
          control.textContent = "In progress";
        });
      }
      if (this.previewReduced) {
        const control = {
          overview: "today",
          google: "result",
          leads: "contact",
          kanban: "move",
        }[view];
        if (view === "google") {
          this.previewControl("query").value = previewQuery;
          this.previewControl("search").click();
          this.previewControl("result")?.click();
        }
        this.previewControl(control)?.setAttribute("data-preview-focus", "");
      }
    }

    renderPreviewTotals(leads) {
      const totals = [
        ["users", leads.length, "Enquiries"],
        ["clock", leads.filter(pending).length, "Open follow-ups"],
        ["check", leads.filter(({ stage }) => stage === 3).length, "Won deals"],
      ];
      this.shadowRoot.querySelector(".preview-metrics").innerHTML = totals
        .map(
          ([symbol, total, label]) =>
            `<div>${icon(symbol)}<strong>${total}</strong><span>${label}</span></div>`,
        )
        .join("");
    }

    previewControl(name) {
      return this.shadowRoot.querySelector(`[data-preview-control="${name}"]`);
    }

    aimPreview(name) {
      const scene = this.shadowRoot.querySelector(".preview-scene");
      const camera = scene.querySelector(".preview-camera");
      const cursor = scene.querySelector(".preview-cursor");
      const target = this.previewControl(name);
      if (!target) return;
      scene
        .querySelector("[data-preview-focus]")
        ?.removeAttribute("data-preview-focus");
      target.setAttribute("data-preview-focus", "");
      const view = scene.getBoundingClientRect();
      const current = camera.getBoundingClientRect();
      const box = target.getBoundingClientRect();
      const feature = scene
        .querySelector(".preview-feature")
        .getBoundingClientRect();
      const previousScale = current.width / camera.offsetWidth;
      const x = (box.left - current.left) / previousScale;
      const y = (box.top - current.top) / previousScale;
      const width = box.width / previousScale;
      const height = box.height / previousScale;
      const featureX = (feature.left - current.left) / previousScale;
      const featureY = (feature.top - current.top) / previousScale;
      const featureWidth = feature.width / previousScale;
      const featureHeight = feature.height / previousScale;
      const scale = Math.max(
        1,
        Math.min(
          1.15,
          (view.width - 8) / featureWidth,
          (view.height - 16) / featureHeight,
        ),
      );
      const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
      const pan = (center, featureStart, featureSize, frame) =>
        clamp(
          frame / 2 - center * scale,
          Math.max(frame * (1 - scale), 4 - featureStart * scale),
          Math.min(0, frame - 4 - (featureStart + featureSize) * scale),
        );
      const left = pan(x + width / 2, featureX, featureWidth, view.width);
      const top = pan(y + height / 2, featureY, featureHeight, view.height);
      this.animatePreviewTransform(
        camera,
        `translate(${left}px, ${top}px) scale(${scale})`,
      );
      const cursorX = x + Math.min(width * 0.6, width - 20);
      const cursorY = y + height / 2;
      cursor.hidden = false;
      this.animatePreviewTransform(
        cursor,
        `translate(${cursorX}px, ${cursorY}px)`,
      );
      const ripple = scene.querySelector(".preview-ripple");
      ripple.style.left = cursorX + "px";
      ripple.style.top = cursorY + "px";
    }

    animatePreviewTransform(element, transform) {
      const from = getComputedStyle(element).transform;
      element.getAnimations().forEach((animation) => animation.cancel());
      element.style.transform = transform;
      element.animate([{ transform: from }, { transform }], {
        duration: 480,
        easing: "cubic-bezier(.22,.7,.25,1)",
      });
    }

    clickPreview(name) {
      const target = this.previewControl(name);
      if (!target) return;
      target.click();
      this.shadowRoot.querySelector(".preview-ripple").animate(
        [
          { transform: "translate(-50%, -50%) scale(.55)", opacity: 0.8 },
          { transform: "translate(-50%, -50%) scale(1.6)", opacity: 0 },
        ],
        { duration: 410, easing: "ease-out" },
      );
    }

    enterWorkspace(mode) {
      if (this.mode === "preview") this.stopPreviewObserver();
      this.mode = mode;
      const root = this.shadowRoot;
      root.querySelector(".landing-preview").hidden = true;
      root.querySelector(".frame").hidden = false;
      root.querySelector(".workspace-navigation").hidden = mode === "guided";
    }

    stepWorkspace(direction) {
      const current = previewViews.findIndex(([view]) => view === this.view);
      const base = current < 0 && direction < 0 ? 0 : current;
      const index =
        (base + direction + previewViews.length) % previewViews.length;
      this.view = previewViews[index][0];
      this.render();
      this.frameWorkspaceControl(
        this.shadowRoot.querySelector(workspaceTargets[this.view]),
      );
    }

    frameWorkspaceControl(target) {
      if (!target) return;
      target.setAttribute("data-workspace-target", "");
      target.scrollIntoView({
        block: "nearest",
        inline: "nearest",
        behavior: "instant",
      });
      this.animateWorkspaceCamera(target);
    }

    animateWorkspaceCamera(target) {
      if (
        !target ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      )
        return;
      const camera = this.shadowRoot.querySelector(".content");
      const view = camera.getBoundingClientRect();
      const control = target.getBoundingClientRect();
      const x = control.left - view.left + control.width / 2;
      const y = control.top - view.top + control.height / 2;
      const panX = Math.max(-8, Math.min(8, (view.width / 2 - x) * 0.045));
      const panY = Math.max(-6, Math.min(6, (view.height / 2 - y) * 0.035));
      camera.getAnimations().forEach((animation) => animation.cancel());
      camera.animate(
        [
          {
            transform: `translate(${panX}px, ${panY}px) scale(.97)`,
            transformOrigin: `${x}px ${y}px`,
          },
          { transform: "scale(1)", transformOrigin: `${x}px ${y}px` },
        ],
        { duration: 340, easing: "ease-out" },
      );
    }

    click(event) {
      const button = event.target.closest("button");
      if (!button) return;
      if (button.hasAttribute("data-preview-toggle")) {
        this.previewPlaying = !this.previewPlaying;
        this.updatePlaybackButton();
        this.syncPreviewPlayback();
        return;
      }
      if (button.dataset.workspaceStep) {
        this.stepWorkspace(Number(button.dataset.workspaceStep));
        return;
      }
      if (button.dataset.tourAction) {
        this.tourAction(button.dataset.tourAction);
        return;
      }
      const {
        view,
        action,
        id,
        period,
        months,
        report,
        work,
        connect,
        key,
        hr,
        analytics,
        account,
        phone,
        product,
        settings,
      } = button.dataset;
      if (view) {
        this.view = view;
        this.render();
      } else if (settings === "save") {
        this.saveSidebar();
      } else if (settings !== undefined) {
        this.settingsTab = Number(settings);
        this.render();
        this.shadowRoot.querySelector(`[data-settings="${settings}"]`)?.focus();
      } else if (button.dataset.admin) {
        this.adminAction(button);
      } else if (product) {
        this.productAction(product, key);
      } else if (phone) {
        this.phoneAction(phone, button);
      } else if (account) {
        this.accountAction(account, key, button);
      } else if (analytics) {
        this.analyticsAction(analytics, key);
      } else if (hr) {
        this.hrAction(hr, key);
      } else if (connect) {
        this.connectAction(connect, key);
      } else if (work) {
        this.workAction(work, Number(id));
      } else if (report) {
        this.view = "overview";
        this.render();
        this.shadowRoot.getElementById(report)?.focus();
      } else if (period) {
        this.period = period;
        this.render();
        this.shadowRoot.querySelector('[data-period="' + period + '"]').focus();
      } else if (months) {
        this.monthRange = Number(months);
        this.renderOverview();
        this.shadowRoot.querySelector('[data-months="' + months + '"]').focus();
      } else if (action === "reset") {
        if (this.tourIndex !== null) this.closeTour(false);
        this.tourSample = null;
        this.leads = copySample();
        this.period = "month";
        this.from = dateValue(firstOfMonth());
        this.to = dateValue(demoDate);
        this.monthRange = 6;
        this.query = "";
        this.searches = {};
        this.work = initialWork();
        this.connectivity = initialConnectivity();
        this.hr = initialHr();
        this.analytics = initialAnalytics();
        this.accounts = initialAccounts();
        this.products = initialProducts();
        this.settingsTab = 0;
        this.admin = initialAdmin();
        this.hiddenSidebar.clear();
        this.rememberSidebar();
        this.telephony = {
          activated: false,
          fasterq: false,
          extensions: [],
          logs: [],
        };
        this.nextId = 8;
        this.view = "overview";
        this.render("Demo reset. Use New lead to try adding an enquiry.");
      } else if (action === "add") {
        this.open();
      } else if (action === "save-results") {
        this.saveDiscovery();
      } else if (action === "cancel") {
        this.shadowRoot.querySelector("dialog").close();
      } else if (action === "edit" || action === "done") {
        const lead = this.leads.find((item) => item.id === Number(id));
        if (!lead) return;
        if (action === "edit") {
          this.open(lead);
        } else {
          lead.done = true;
          this.render("Follow-up completed for " + lead.name + ".");
          const queueAction = this.shadowRoot.querySelector(
            '[data-action="done"]',
          );
          (
            queueAction ??
            this.shadowRoot.querySelector('[data-view="followups"]')
          ).focus();
        }
      }
    }

    seedTour() {
      if (this.tourSample) return;
      const lead = this.nextId++;
      const sprint = this.work.nextSprint++;
      const task = this.work.nextTask++;
      this.tourSample = { lead, task };
      this.leads.push({
        id: lead,
        name: tourCompany,
        source: discovery.google.source,
        stage: 0,
        age: 0,
        followup: "Prepare a sample demo agenda",
        done: false,
      });
      this.work.sprints.push({
        id: sprint,
        title: "Product tour",
        department: "Sales",
        code: "TOUR",
        goal: "Prepare a sample CRM demo",
        start: dateValue(demoDate),
        end: dateValue(new Date(demoDate.getTime() + dayMs * 7)),
        state: "Active",
        team: [0],
      });
      this.work.tasks.push({
        id: task,
        sprint,
        title: "Prepare Harborfield demo",
        state: "To Do",
        assignee: 0,
        dueDate: dateValue(new Date(demoDate.getTime() + dayMs)),
      });
    }

    tourAction(action) {
      if (action === "start" || action === "restart") {
        if (action === "start") {
          this.tourCompleted = false;
          this.dispatchEvent(
            new CustomEvent("bizgenix-demo-tour", {
              bubbles: true,
              detail: "started",
            }),
          );
        }
        this.enterWorkspace("guided");
        this.seedTour();
        this.showTourStep(0);
      } else if (action === "skip" || action === "explore") {
        this.closeTour();
      } else if (action === "back" && this.tourIndex > 0) {
        this.showTourStep(this.tourIndex - 1);
      } else if (action === "next" && this.tourIndex < tourSteps.length) {
        this.showTourStep(this.tourIndex + 1);
      } else if (action === "target") {
        if (!this.markTourTarget()) this.showTourStep(this.tourIndex);
        this.revealTourTarget(true);
      }
    }

    showTourStep(index) {
      const root = this.shadowRoot;
      const panel = root.querySelector(".tour-panel");
      this.tourIndex = index;
      this.observeTourLayout();
      const step = this.currentTourStep();
      panel.hidden = false;
      panel.querySelector(".tour-counter").textContent = step
        ? `Step ${index + 1} of ${tourSteps.length}`
        : `${tourSteps.length} of ${tourSteps.length} steps`;
      const title = panel.querySelector("#tour-title");
      title.textContent = step?.title ?? "Tour complete";
      panel.querySelector("#tour-instruction").textContent =
        step?.instruction ??
        "Keep exploring the sample workspace or book a live walkthrough.";
      panel.querySelector('[data-tour-action="back"]').disabled = index === 0;
      panel.querySelector('[data-tour-action="next"]').disabled = !step;
      panel.querySelector('[data-tour-action="target"]').hidden = !step;
      panel.querySelector('[data-tour-action="skip"]').hidden = !step;
      panel.querySelector(".tour-finish").hidden = Boolean(step);

      if (step) {
        this.view = step.view;
        if (step.view === "leads") this.query = "";
        if (step.view === "kanban") {
          const task = this.work.tasks.find(
            ({ id }) => id === this.tourSample.task,
          );
          this.work.sprint = task.sprint;
          this.work.filters = {
            text: "",
            assignee: "",
            priority: "",
            type: "",
          };
        }
        if (step.view === "sprints") this.work.tab = "backlog";
        this.render();
      } else {
        this.markTourTarget();
        if (!this.tourCompleted) {
          this.tourCompleted = true;
          this.dispatchEvent(
            new CustomEvent("bizgenix-demo-tour", {
              bubbles: true,
              detail: "completed",
            }),
          );
        }
      }
      title.focus({ preventScroll: true });
      this.revealTourTarget();
      this.animateWorkspaceCamera(this.markTourTarget());
    }

    closeTour(restoreFocus = true) {
      this.tourIndex = null;
      this.stopTourLayout();
      this.markTourTarget();
      this.shadowRoot.querySelector(".tour-panel").hidden = true;
      const wasPreview = this.mode === "preview";
      this.enterWorkspace("explore");
      if (wasPreview) this.render();
      if (restoreFocus) {
        const focus = this.shadowRoot.querySelector(".heading h2");
        focus.tabIndex = -1;
        focus.focus({ preventScroll: true });
        focus.scrollIntoView({ block: "nearest", behavior: "instant" });
      }
    }

    currentTourStep() {
      const step = tourSteps[this.tourIndex];
      if (step?.view !== "kanban") return step;
      const task = this.work.tasks.find(
        ({ id }) => id === this.tourSample.task,
      );
      if (task.sprint !== 0) return step;
      return {
        ...step,
        view: "sprints",
        target: `[data-work="task"][data-id="${task.id}"]`,
        instruction: "Open the sample task and assign it to a sprint.",
      };
    }

    markTourTarget() {
      const root = this.shadowRoot;
      const step = this.currentTourStep();
      const selector =
        typeof step?.target === "function"
          ? step.target(this.tourSample)
          : step?.target;
      const previous = root.querySelector("[data-tour-target]");
      const target =
        this.view === step?.view ? root.querySelector(selector) : null;
      if (previous !== target) {
        previous?.removeAttribute("data-tour-target");
        previous?.removeAttribute("aria-describedby");
        if (target) {
          target.setAttribute("data-tour-target", "");
          target.setAttribute("aria-describedby", "tour-instruction");
        }
      }
      return target;
    }

    revealTourTarget(focus = false) {
      const target = this.markTourTarget();
      if (!target) return;
      if (focus) target.focus({ preventScroll: true });
      // Instant scrolling also works while the landing page uses smooth scrolling.
      target.scrollIntoView({
        block: "center",
        inline: "nearest",
        behavior: "instant",
      });
      this.keepTourTargetAbovePanel();
    }

    observeTourLayout() {
      if (this.tourLayout) return;
      this.tourLayout = new AbortController();
      this.setAttribute("data-tour-open", "");
      const options = { signal: this.tourLayout.signal };
      window.addEventListener(
        "bizgenix-consent-layout",
        this.keepTourTargetAbovePanel,
        options,
      );
      window.addEventListener("resize", this.keepTourTargetAbovePanel, options);
    }

    stopTourLayout() {
      this.tourLayout?.abort();
      this.tourLayout = null;
      this.removeAttribute("data-tour-open");
    }

    keepTourTargetAbovePanel = () => {
      const target = this.shadowRoot.querySelector("[data-tour-target]");
      const panel = this.shadowRoot.querySelector(".tour-panel");
      if (
        !target ||
        panel.hidden ||
        this.shadowRoot.querySelector("dialog[open]")
      )
        return;
      const overlap =
        target.getBoundingClientRect().bottom +
        16 -
        panel.getBoundingClientRect().top;
      if (overlap > 0) window.scrollBy({ top: overlap, behavior: "instant" });
    };

    render(message) {
      const root = this.shadowRoot;
      root.querySelectorAll(".nav-group").forEach((group) => {
        const items = Array.from(group.querySelectorAll("[data-view]"));
        items.forEach((item) => {
          item.hidden = this.hiddenSidebar.has(item.dataset.view);
        });
        group.hidden = items.every((item) => item.hidden);
      });
      root.querySelectorAll("[data-view]").forEach((button) => {
        button.setAttribute(
          "aria-pressed",
          String(button.dataset.view === this.view),
        );
      });
      root.querySelector(".heading h2").textContent = views[this.view].title;
      root.querySelector(".subtle").textContent = views[this.view].help;
      root.querySelector(".subtle").hidden = !views[this.view].help;
      const isDiscovery = Boolean(discovery[this.view]);
      const isWork = ["sprints", "kanban"].includes(this.view);
      const isConnectivity = ["integrations", "templates"].includes(this.view);
      const isHr = hrViews.includes(this.view);
      const isAnalytics = ["reports", "leaderboard"].includes(this.view);
      const isAccounts = ["invoices", "sla"].includes(this.view);
      const isPhone = ["bizCall", "fasterq"].includes(this.view);
      const isProduct = ["productVoice", "productChat"].includes(this.view);
      const isSettings = this.view === "settings";
      root
        .querySelector(".frame")
        .classList.toggle("settings-frame", isSettings);
      root
        .querySelector(".heading")
        .classList.toggle(
          "kanban-heading",
          this.view === "kanban" ||
            this.view === "fasterq" ||
            isProduct ||
            isSettings,
        );
      root.querySelector(".heading .work-actions")?.remove();
      root
        .querySelector(".heading")
        .classList.toggle("discovery-heading", isDiscovery || isAnalytics);
      root.querySelector('[data-action="add"]').hidden =
        isDiscovery ||
        isWork ||
        isConnectivity ||
        isHr ||
        isAnalytics ||
        isAccounts ||
        isPhone ||
        isSettings ||
        isProduct;
      root.querySelector(".dashboard-switch").hidden =
        isDiscovery ||
        isWork ||
        isConnectivity ||
        isHr ||
        isAnalytics ||
        isAccounts ||
        isPhone ||
        isSettings ||
        isProduct;
      root.querySelector(".helper").textContent =
        message ??
        (isDiscovery ||
        isWork ||
        isConnectivity ||
        isHr ||
        isAnalytics ||
        isAccounts ||
        isPhone ||
        isSettings ||
        isProduct
          ? ""
          : "Try adding a lead, moving its stage and completing a follow-up.");
      const content = root.querySelector(".content");
      content.classList.toggle(
        "connect-template-layout",
        this.view === "templates",
      );
      if (isSettings) {
        this.renderSettings(content);
      } else if (isProduct) {
        this.renderProducts(content);
      } else if (isPhone) {
        this.renderPhone(content);
      } else if (isAccounts) {
        this.renderAccounts(content);
      } else if (isAnalytics) {
        this.renderAnalytics(content);
      } else if (isHr) {
        this.renderHr(content);
      } else if (isConnectivity) {
        this.renderConnectivity(content);
      } else if (isWork) {
        this.renderWork(content);
      } else if (isDiscovery) {
        this.renderDiscovery(content);
      } else if (this.view === "overview") {
        content.innerHTML = `
          <div class="period" aria-label="Dashboard date filter">
            ${Object.entries(periods)
              .map(
                ([key, label]) => `
              <button type="button" data-period="${key}" aria-pressed="${this.period === key}">${label}</button>`,
              )
              .join("")}
          </div>
          ${
            this.period === "custom"
              ? `<div class="custom-dates">
            <label>Start date <input type="date" name="from" value="${this.from}" max="${dateValue(demoDate)}"></label>
            <label>End date <input type="date" name="to" value="${this.to}" max="${dateValue(demoDate)}"></label>
          </div>`
              : ""
          }
          <div class="metrics"></div>
          <div class="dashboard-charts"></div>`;
        this.renderOverview();
      } else if (this.view === "leads") {
        content.innerHTML = `
          <section class="panel" aria-label="Sales pipeline">
            <div class="panel-head"><h3>Sales pipeline</h3><input class="field filter" name="search" type="search" aria-label="Search sample leads" placeholder="Search sample leads"></div>
            <div class="board"></div>
          </section>`;
        content.querySelector("input").value = this.query;
        this.renderBoard();
      } else if (this.view === "calendar") {
        const tasks = this.leads.filter(
          (lead) => lead.stage === 2 || pending(lead),
        );
        content.innerHTML = `
          <section class="panel" aria-label="Sample activities">
            <div class="panel-head"><div><h3>Scheduled activities</h3><p class="meta">Wednesday, 25 November</p></div></div>
            ${
              tasks.length
                ? `<ul class="queue">${tasks
                    .map(
                      (lead) => `
              <li class="row"><div><strong>${escape(lead.name)}</strong><p class="meta">${lead.stage === 2 ? "Product demo" : escape(lead.followup)}</p></div>
                <button type="button" data-action="edit" data-id="${lead.id}" aria-label="Open ${escape(lead.name)}">View lead</button></li>`,
                    )
                    .join("")}</ul>`
                : '<p class="empty">No scheduled activities.</p>'
            }
          </section>`;
      } else {
        const queue = this.leads.filter(pending);
        content.innerHTML = `
          <section class="panel" aria-label="Pending follow-ups">
            <div class="panel-head"><h3>Pending follow-ups</h3><span class="meta">${queue.length} open</span></div>
            ${
              queue.length
                ? `<ul class="queue">${queue
                    .map(
                      (lead) => `
              <li class="row"><div><strong>${escape(lead.name)}</strong><p class="meta">${escape(lead.followup)}</p></div>
                <button type="button" data-action="done" data-id="${lead.id}" aria-label="Complete follow-up for ${escape(lead.name)}">Mark done</button>
              </li>`,
                    )
                    .join("")}</ul>`
                : '<p class="empty">No pending follow-ups.</p>'
            }
          </section>`;
      }
      this.markTourTarget();
    }

    renderWork(content) {
      const onBoard = this.view === "kanban";
      const { sprints, sprint, tab, query } = this.work;
      const heading = this.shadowRoot.querySelector(".heading");
      if (!onBoard)
        heading.insertAdjacentHTML(
          "beforeend",
          `
        <div class="work-actions">
          <button type="button" data-work="task">${icon("check")} Add Task</button>
          <button type="button" class="primary" data-work="sprint">${icon("sprint")} New Sprint</button>
        </div>`,
        );
      if (onBoard) {
        const selected = sprints.find((item) => item.id === sprint);
        content.innerHTML = `<section class="kanban" aria-label="Sprint tasks">
          <div class="kanban-sprint">
            <span class="sprint-state" data-state="${selected.state}">${selected.state} Sprint</span>
            <div class="sprint-line"><select class="field" name="board-sprint" aria-label="Sprint">${this.sprintOptions()}</select>
              <span class="meta">${shortDate.format(new Date(selected.start))} – ${shortDate.format(new Date(selected.end))}</span></div>
          </div>
          <div class="kanban-toolbar">
            <div class="sprint-progress"></div>
            <div class="kanban-tools">
              <input type="search" class="field" name="task-filter" aria-label="Filter tasks" placeholder="Filter tasks...">
              <button type="button" data-work="team-details">${icon("users")} Team Details</button>
              <select class="field" data-filter="assignee" aria-label="Filter assignees">${option("All Assignees", "")}${team.map(({ name }, index) => option(name, index)).join("")}${option("Unassigned", "none")}</select>
              <select class="field" data-filter="priority" aria-label="Filter priorities">${option("All Priorities", "")}${taskPriorities.map((choice) => option(choice, choice)).join("")}</select>
              <select class="field" data-filter="type" aria-label="Filter types">${option("All Types", "")}${taskTypes.map((choice) => option(choice, choice)).join("")}</select>
              <button type="button" class="seq-switch" data-work="sequence" aria-pressed="${this.work.sequence}" aria-label="Show task sequence">SEQ <i aria-hidden="true"></i></button>
              <button type="button" data-work="fields">${icon("tasks")} Edit Fields</button>
              <button type="button" class="primary" data-work="task">+ Create Task</button>
            </div>
          </div>
          <div class="task-board"></div>
        </section>`;
        content.querySelector("[name=board-sprint]").value = sprint;
        content.querySelector("[name=task-filter]").value =
          this.work.filters.text;
        content.querySelectorAll("[data-filter]").forEach((select) => {
          select.value = this.work.filters[select.dataset.filter];
        });
        this.renderTaskBoard();
        return;
      }
      const summaries = [
        ["Active Sprints", "Active", "Currently running", "clock"],
        ["Planning", "Planning", "Sprints pending", "sprint"],
        ["Completed Sprints", "Completed", "All time", "check"],
      ];
      content.innerHTML = `
        <div class="metrics sprint-metrics">${summaries
          .map(
            ([label, state, note, symbol]) => `
          <article class="metric sprint-metric"><div><strong>${label}</strong>${icon(symbol)}</div>
            <b>${sprints.filter((item) => item.state === state).length}</b><p>${note}</p></article>`,
          )
          .join("")}</div>
        <div class="work-toolbar">
          <div class="period" aria-label="Sprint views">
            <button type="button" data-work="all" aria-pressed="${tab === "all"}">All Sprints</button>
            <button type="button" data-work="backlog" aria-pressed="${tab === "backlog"}">Backlog</button>
          </div>
          <input class="field filter" type="search" name="sprint-search" placeholder="Search sprints..." aria-label="Search sprints" ${tab === "backlog" ? "hidden" : ""}>
        </div>
        <div class="sprint-list"></div>`;
      content.querySelector("[name=sprint-search]").value = query;
      this.renderSprintList();
    }

    sprintOptions(includeBacklog = false) {
      return (
        (includeBacklog ? option("Backlog (no sprint)", 0) : "") +
        this.work.sprints
          .map((sprint) => option(escape(sprint.title), sprint.id))
          .join("")
      );
    }

    renderSprintList() {
      const target = this.shadowRoot.querySelector(".sprint-list");
      if (this.work.tab === "backlog") {
        const tasks = this.work.tasks.filter((task) => !task.sprint);
        target.innerHTML = `<section class="panel" aria-label="Backlog tasks"><div class="panel-head"><h3>Backlog</h3></div>
          ${
            tasks.length
              ? `<ul class="queue">${tasks
                  .map(
                    (
                      task,
                    ) => `<li class="row"><strong>${escape(task.title)}</strong>
            <button type="button" data-work="task" data-id="${task.id}" aria-label="Assign ${escape(task.title)} to a sprint">Assign to sprint</button></li>`,
                  )
                  .join("")}</ul>`
              : '<p class="empty">No tasks in the backlog.</p>'
          }</section>`;
        return;
      }
      const query = this.work.query.trim().toLowerCase();
      const sprints = this.work.sprints.filter((sprint) =>
        sprint.title.toLowerCase().includes(query),
      );
      target.innerHTML = sprints.length
        ? sprints
            .map(
              (sprint) => `
        <article class="panel sprint-item">
          <div><h3><span class="sprint-state">${sprint.state}</span> ${escape(sprint.title)}</h3>
            ${sprint.goal ? `<p>${escape(sprint.goal)}</p>` : ""}
            <p>${icon("clock")} ${workDate.format(new Date(sprint.start))} – ${workDate.format(new Date(sprint.end))}</p>
            <p>${icon("users")} Created by Demo User${sprint.team.length ? " · " + sprint.team.length + " assigned" : ""}</p>
          </div>
          <div class="work-actions">
            <button type="button" class="primary" data-work="team" data-id="${sprint.id}" aria-label="Assign Team to ${escape(sprint.title)}">Assign Team</button>
            <button type="button" data-work="sprint" data-id="${sprint.id}" aria-label="Edit ${escape(sprint.title)}">Edit</button>
          </div>
        </article>`,
            )
            .join("")
        : '<p class="empty">No matching sprints.</p>';
    }

    renderTaskBoard(message) {
      const root = this.shadowRoot;
      const tasks = this.work.tasks.filter(
        (task) => task.sprint === this.work.sprint,
      );
      const completed = tasks.filter((task) => task.state === "Done").length;
      const percent = tasks.length
        ? Math.round((100 * completed) / tasks.length)
        : 0;
      const filters = this.work.filters;
      const visible = tasks.filter(
        (task) =>
          (task.title + " " + (task.code ?? ""))
            .toLowerCase()
            .includes(filters.text) &&
          (!filters.assignee ||
            (filters.assignee === "none"
              ? !getAssignees(task).length
              : getAssignees(task).includes(Number(filters.assignee)))) &&
          (!filters.priority ||
            filters.priority === (task.priority ?? "Medium")) &&
          (!filters.type || filters.type === (task.type ?? "Task")),
      );
      root.querySelector(".sprint-progress").innerHTML = `
        <progress max="100" value="${percent}" aria-label="Sprint completion"></progress>
        <span>${percent}% done</span><span aria-hidden="true">•</span><span>${tasks.length} tasks</span>`;
      root.querySelector(".task-board").innerHTML = taskStates
        .map((state, index) => {
          const matching = visible.filter((task) => task.state === state);
          return `<section class="column task-lane" data-tone="${index}" data-task-lane="${state}" aria-label="${state}">
          <h3><i aria-hidden="true"></i> ${state} <span>${matching.length}</span></h3>
          ${
            matching.length
              ? matching
                  .map(
                    (task) => `
            <article class="task-card" data-drag-task="${task.id}" draggable="true">
              <button type="button" class="task-title" data-work="task" data-id="${task.id}">
                ${this.work.sequence ? `<small class="task-seq" aria-hidden="true">${escape(task.code ?? "#" + task.id)}</small> ` : ""}${escape(task.title)}</button>
              <div class="task-meta">
                ${
                  this.work.fields.assignee
                    ? `<span>${
                        getAssignees(task)
                          .map((index) => team[index].name)
                          .join(", ") || "Unassigned"
                      }</span>`
                    : ""
                }
                ${this.work.fields.priority ? `<span>${task.priority ?? "Medium"}</span>` : ""}
                ${this.work.fields.type ? `<span>${task.type ?? "Task"}</span>` : ""}
                ${task.dueDate ? `<span>Due ${shortDate.format(new Date(task.dueDate))}</span>` : ""}
              </div>
              <select class="field" name="task-status" data-id="${task.id}" aria-label="Status for ${escape(task.title)}">${taskStates
                .map(
                  (choice) =>
                    `<option ${choice === state ? "selected" : ""}>${choice}</option>`,
                )
                .join("")}</select>
            </article>`,
                  )
                  .join("")
              : '<p class="drop-hint">Drop tasks here</p>'
          }
        </section>`;
        })
        .join("");
      if (message) root.querySelector(".helper").textContent = message;
      this.markTourTarget();
    }

    moveTask(id, state) {
      const task = this.work.tasks.find(
        (entry) => entry.id === id && entry.sprint === this.work.sprint,
      );
      if (!task || !taskStates.includes(state) || task.state === state)
        return false;
      task.state = state;
      this.renderTaskBoard(task.title + " moved to " + state + ".");
      return true;
    }

    openTaskEditor(dialog, entry) {
      const title = entry
        ? "Edit Task"
        : this.view === "kanban"
          ? "Create Task"
          : "Add Task";
      const selected = getAssignees(entry);
      dialog.innerHTML = `
        <form class="work-form task-editor" data-kind="task" data-id="${entry?.id ?? 0}">
          <header class="task-dialog-header"><h3 id="work-dialog-title">${title}</h3>
            <button type="button" data-work="cancel" class="task-dialog-close" aria-label="Close task form">×</button></header>
          <div class="task-dialog-body">
            <div class="task-form-row task-type-row">
              <fieldset class="task-type"><legend>Type</legend>
                <div>${taskTypes.map((type, index) => `<label><input type="radio" name="type" value="${type}" ${(entry?.type ?? "Task") === type ? "checked" : ""}><span data-type="${index}"><i aria-hidden="true"></i>${type}</span></label>`).join("")}</div>
              </fieldset>
              <label>Priority <select class="field" name="priority">${taskPriorities.map((choice) => option(choice, choice)).join("")}</select></label>
            </div>
            <div class="task-form-row task-title-row">
              <label><span>Title <span aria-hidden="true">*</span></span><input class="field" name="workTitle" maxlength="70" placeholder="What needs to be done?" required autofocus></label>
              <label>Task ID / Code <input class="field" name="taskCode" readonly></label>
            </div>
            <label>Description <textarea class="field" name="description" maxlength="500" rows="3" placeholder="Add more detail..."></textarea></label>
            <label><span>Department <small>· set by sprint</small></span><input class="field" name="department" readonly></label>
            <div class="task-form-row">
              <div class="task-assignee"><span id="task-assignee-label">Assignee</span>
                <details><summary class="field" aria-labelledby="task-assignee-label task-assignee-summary">
                  ${icon("users")} <span id="task-assignee-summary">Select Assignee(s)...</span></summary>
                  <div class="task-assignee-options">${team
                    .map(
                      ({ name }, index) =>
                        `<label><input type="checkbox" name="assignee" value="${index}" ${selected.includes(index) ? "checked" : ""}> ${name}</label>`,
                    )
                    .join("")}</div>
                </details>
              </div>
              <label>Sprint <select class="field" name="sprint">${this.sprintOptions(true)}</select></label>
            </div>
            <div class="task-form-row">
              <label><span>Due Date ${entry ? "" : '<span aria-hidden="true">*</span>'}</span><input class="field" type="date" name="dueDate" ${entry ? "" : "required"}></label>
              <label>Est. Hours <input class="field" type="number" name="estimatedHours" min="0" max="10000" step="any" placeholder="0"></label>
            </div>
            ${entry ? `<label>Task status <select class="field" name="state">${taskStates.map((state) => option(state, state)).join("")}</select></label>` : ""}
          </div>
          <div class="actions task-dialog-footer"><button type="button" data-work="cancel">Cancel</button>
            <button type="submit" class="primary">${entry ? "Save Task" : "Create Task"}</button></div>
        </form>`;
      const form = dialog.querySelector("form");
      form.elements.sprint.value =
        entry?.sprint ??
        (this.work.tab === "backlog" && this.view === "sprints"
          ? 0
          : this.work.sprint);
      form.elements.workTitle.value = entry?.title ?? "";
      form.elements.priority.value = entry?.priority ?? "Medium";
      form.elements.description.value = entry?.description ?? "";
      form.elements.dueDate.value = entry?.dueDate ?? "";
      form.elements.estimatedHours.value = entry?.estimatedHours ?? "";
      if (entry) form.elements.state.value = entry.state;
      this.updateTaskFields(form);
      dialog.showModal();
    }

    updateTaskFields(form) {
      const current = this.work.sprints.find(
        (sprint) => sprint.id === Number(form.elements.sprint.value),
      );
      const entry = this.work.tasks.find(
        (task) => task.id === Number(form.dataset.id),
      );
      const prefix =
        current?.code ??
        (current ? "SPR" + String(current.id).padStart(2, "0") : "BACKLOG");
      form.elements.taskCode.value =
        entry?.code ?? prefix + "_" + (entry?.id ?? this.work.nextTask);
      form.elements.department.value = current?.department ?? "Unassigned";
      const names = new FormData(form)
        .getAll("assignee")
        .map((index) => team[Number(index)].name);
      form.querySelector("#task-assignee-summary").textContent = names.length
        ? names.join(", ")
        : "Select Assignee(s)...";
    }

    workAction(action, id) {
      const dialog = this.shadowRoot.querySelector(".work-dialog");
      if (action === "cancel") {
        dialog.close();
        return;
      }
      if (action === "sequence") {
        this.work.sequence = !this.work.sequence;
        this.shadowRoot
          .querySelector('[data-work="sequence"]')
          .setAttribute("aria-pressed", String(this.work.sequence));
        this.renderTaskBoard();
        return;
      }
      if (action === "team-details") {
        const selected = this.work.sprints.find(
          (item) => item.id === this.work.sprint,
        );
        dialog.innerHTML = `<h3 id="work-dialog-title">Team Details</h3><p class="meta">${escape(selected.title)}</p>
          ${selected.team.length ? `<ul class="team-members">${selected.team.map((index) => `<li>${team[index].name} · ${team[index].department}</li>`).join("")}</ul>` : '<p class="empty">No team members assigned.</p>'}
          <div class="actions"><button type="button" data-work="cancel">Close</button></div>`;
        dialog.showModal();
        return;
      }
      if (action === "fields") {
        dialog.innerHTML = `<form class="work-form" data-kind="fields">
          <h3 id="work-dialog-title">Edit Fields</h3>
          <fieldset class="team-list"><legend>Show on task cards</legend>${Object.entries(
            taskFields,
          )
            .map(
              ([key, label]) =>
                `<label><input type="checkbox" name="field" value="${key}" ${this.work.fields[key] ? "checked" : ""}> ${label}</label>`,
            )
            .join("")}</fieldset>
          <div class="actions"><button type="button" data-work="cancel">Cancel</button><button type="submit" class="primary">Save Fields</button></div>
        </form>`;
        dialog.showModal();
        return;
      }
      if (action === "all" || action === "backlog") {
        this.work.tab = action;
        this.render();
        this.shadowRoot.querySelector('[data-work="' + action + '"]').focus();
        return;
      }
      const entry =
        action === "task"
          ? this.work.tasks.find((task) => task.id === id)
          : this.work.sprints.find((sprint) => sprint.id === id);
      if (action === "task") {
        this.openTaskEditor(dialog, entry);
        return;
      }
      const title =
        action === "team"
          ? "Assign Team"
          : entry
            ? "Edit Sprint"
            : "New Sprint";
      let fields;
      if (action === "team") {
        if (!entry) return;
        fields = `<p class="meta">${escape(entry.title)}</p><fieldset class="team-list"><legend>Team members</legend>${team
          .map(
            ({ name }, index) =>
              `<label><input type="checkbox" name="member" value="${index}" ${entry.team.includes(index) ? "checked" : ""}> ${name}</label>`,
          )
          .join("")}</fieldset>`;
      } else {
        fields = `<label>Sprint name <input class="field" name="workTitle" maxlength="60" required autofocus></label>
          <label>Goal (optional) <input class="field" name="goal" maxlength="100"></label>
          <div class="work-dates"><label>Start date <input class="field" name="start" type="date" required></label>
          <label>End date <input class="field" name="end" type="date" required></label></div>
          <label>Sprint status <select class="field" name="state">${sprintStates.map((state) => option(state, state)).join("")}</select></label>
          <label>Department <select class="field" name="department">${departments.map((item) => option(item, item)).join("")}</select></label>`;
      }
      dialog.innerHTML = `<form class="work-form" data-kind="${action}" data-id="${entry?.id ?? 0}"><h3 id="work-dialog-title">${title}</h3>
        ${fields}<div class="actions"><button type="button" data-work="cancel">Cancel</button>
        <button type="submit" class="primary">${action === "team" ? "Save Team" : "Save Sprint"}</button></div></form>`;
      const form = dialog.querySelector("form");
      if (action !== "team") {
        form.elements.workTitle.value = entry?.title ?? "";
        form.elements.state.value = entry?.state ?? sprintStates[0];
      }
      if (action === "sprint") {
        form.elements.start.value = entry?.start ?? dateValue(demoDate);
        form.elements.end.value = entry?.end ?? dateValue(demoDate);
        form.elements.goal.value = entry?.goal ?? "";
        form.elements.department.value = entry?.department ?? departments[0];
      }
      dialog.showModal();
    }

    saveWork(event) {
      event.preventDefault();
      const form = event.target;
      const { kind, id } = form.dataset;
      const data = new FormData(form);
      if (kind === "fields") {
        const enabled = new Set(data.getAll("field"));
        this.work.fields = Object.fromEntries(
          Object.keys(taskFields).map((key) => [key, enabled.has(key)]),
        );
        this.shadowRoot.querySelector(".work-dialog").close();
        this.renderTaskBoard("Task card fields updated.");
        return;
      }
      const title = String(data.get("workTitle") ?? "").trim();
      let message;
      if (kind === "team") {
        const sprint = this.work.sprints.find((item) => item.id === Number(id));
        if (!sprint) return;
        sprint.team = data.getAll("member").map(Number);
        message = "Team assignment saved for " + sprint.title + ".";
      } else if (!title) {
        form.elements.workTitle.setCustomValidity("Enter a name to continue.");
        form.elements.workTitle.reportValidity();
        return;
      } else if (kind === "sprint") {
        const start = String(data.get("start"));
        const end = String(data.get("end"));
        if (start > end) {
          form.elements.end.setCustomValidity(
            "End date must be on or after the start date.",
          );
          form.elements.end.reportValidity();
          return;
        }
        const sprint = this.work.sprints.find((item) => item.id === Number(id));
        const values = {
          title,
          start,
          end,
          goal: String(data.get("goal")).trim(),
          state: String(data.get("state")),
          department: String(data.get("department")),
        };
        if (sprint) Object.assign(sprint, values);
        else
          this.work.sprints.push({
            ...values,
            id: this.work.nextSprint++,
            team: [],
          });
        this.work.sprint = sprint?.id ?? this.work.nextSprint - 1;
        this.work.tab = "all";
        this.work.query = "";
        message = title + " saved.";
      } else {
        const task = this.work.tasks.find((item) => item.id === Number(id));
        const values = {
          title,
          sprint: Number(data.get("sprint")),
          state: String(data.get("state") ?? taskStates[0]),
          assignees: data.getAll("assignee").map(Number),
          priority: String(data.get("priority")),
          type: String(data.get("type")),
          code: String(data.get("taskCode")),
          description: String(data.get("description")).trim(),
          dueDate: String(data.get("dueDate")),
          estimatedHours: Number(data.get("estimatedHours")),
        };
        if (task) Object.assign(task, values);
        else this.work.tasks.push({ ...values, id: this.work.nextTask++ });
        if (values.sprint) {
          this.work.sprint = values.sprint;
          this.work.filters = {
            text: "",
            assignee: "",
            priority: "",
            type: "",
          };
          this.view = "kanban";
        } else {
          this.work.tab = "backlog";
          this.view = "sprints";
        }
        message = title + " saved.";
      }
      this.shadowRoot.querySelector(".work-dialog").close();
      this.render(message);
    }

    renderSettings(content) {
      const menu = settingsTabs
        .map(
          ([name, itemIcon], index) =>
            `<button type="button" data-settings="${index}" aria-pressed="${index === this.settingsTab}">${icon(itemIcon)}${name}</button>`,
        )
        .join("");
      let panel;
      if (this.settingsTab === 0) {
        const groups = Array.from(
          this.shadowRoot.querySelectorAll(".nav-group"),
        ).map((group) => {
          const label = escape(group.querySelector("span").textContent);
          const options = Array.from(group.querySelectorAll("[data-view]"))
            .map((item) => {
              const view = item.dataset.view;
              const checked = this.hiddenSidebar.has(view) ? "" : "checked";
              return `<label class="settings-option">
                ${item.querySelector("svg").outerHTML}<span>${escape(item.textContent.trim())}</span>
                <input type="checkbox" role="switch" name="${view}" ${checked}>
              </label>`;
            })
            .join("");
          return `<fieldset class="settings-group">
            <legend>${label}</legend>
            <div class="settings-options">${options}</div>
          </fieldset>`;
        });
        panel = `<section aria-label="Sidebar Customization">
          <header class="settings-card settings-header">
            <div><h3>Sidebar Customization</h3>
            <p>Choose which tabs you want to see in your sidebar. Dashboard and Settings stay pinned.</p></div>
            <button type="button" class="primary" data-settings="save">${icon("check")} Save Preferences</button>
          </header>
          ${groups.join("")}
        </section>`;
      } else {
        panel = this.renderAdminPanel();
      }
      content.innerHTML = `<div class="settings-layout">
        <nav class="settings-menu" aria-label="Admin area">
          <h3>Admin Area</h3>${menu}
        </nav>
        <div class="settings-panel" data-tab="${this.settingsTab}">${panel}</div>
      </div>`;
      content
        .querySelector("[data-admin-form]")
        ?.addEventListener("submit", (event) => this.saveAdmin(event));
      if (this.settingsTab === 11) this.renderSessionHistory();
    }

    renderAdminPanel() {
      const { catalog, gateways, audit, auditFilter, callSettings } =
        this.admin;
      const card = (body) =>
        `<section class="settings-card admin-card">${body}</section>`;
      const form = (
        key,
        body,
        label = "Save",
      ) => `<form data-admin-form="${key}">${body}
        <div class="admin-save"><button class="primary" type="submit">${label}</button></div></form>`;
      const [title, symbol] = settingsTabs[this.settingsTab];
      const heading = `<h3>${icon(symbol)}${title}</h3>`;
      switch (this.settingsTab) {
        case 1:
          return card(`${heading}<p>Export your CRM data to CSV format.</p>
            <button type="button" data-admin="export">Export Leads (CSV)</button>`);
        case 2:
          return card(this.renderPermissions(form));
        case 3:
          return card(`${heading}<p>Manage products and list prices shown in the Product Enquiry selector. Selecting a product fills the sample deal value.</p>
            <p class="admin-notice">Removing a product hides it from new enquiries. Existing leads keep the product and saved value.</p>
            ${
              catalog.length
                ? this.hrTable(
                    ["Product", "List price", "Actions"],
                    catalog.map(({ id, name, price }) => [
                      escape(name),
                      catalogPrice.format(price),
                      `<button type="button" data-admin="remove-product" data-id="${id}" aria-label="Remove ${escape(name)}">Remove</button>`,
                    ]),
                    "",
                  )
                : "<p><em>No products yet. Add one below.</em></p>"
            }
            <form class="admin-inline" data-admin-form="catalog">
              <input class="field" name="productName" aria-label="Product name" maxlength="60" placeholder="Product name, e.g. CRM, BizgenixVoice, LMS" required>
              <input class="field" name="price" aria-label="Pricing (₹)" placeholder="₹ Pricing" type="number" min="0" max="10000000" step=".01" required>
              <button type="submit" class="primary">+ Add</button>
            </form>`);
        case 4:
          return card(this.renderScoring(form));
        case 5:
          return card(this.renderTiming(form));
        case 6:
          return this.telephony.activated
            ? card(
                form(
                  "calls",
                  `${heading}<p>Configure sample calling mode and call routing.</p>
            <div class="admin-grid"><label>Calling mode<select class="field" name="mode">${this.adminOptions(["Click-to-call", "Manual"], callSettings.mode)}</select></label>
            <label>Call routing<select class="field" name="routing">${this.adminOptions(["Assigned agent", "Round robin"], callSettings.routing)}</select></label></div>`,
                ),
              )
            : `<section class="admin-lock"><span>${icon("wallet")}</span><h3>Purchase Bizgenix Call first</h3>
            <p>Calling mode and call routing are part of Bizgenix Call. Activate it in the demo to unlock these settings.</p>
            <button class="primary" type="button" data-view="bizCall">${icon("clock")} Purchase Bizgenix Call</button></section>`;
        case 7:
          return card(this.renderCallScoring(form));
        case 8: {
          const types = [...new Set(audit.map(([, type]) => type))];
          const events = audit.filter(
            ([, type]) => !auditFilter || type === auditFilter,
          );
          return card(`<header class="settings-header"><div>${heading}<p>Track workspace activity and security events.</p></div>
            <select class="field" name="admin-audit" aria-label="Filter audit events">${this.adminOptions([["", "All Events"], ...types], auditFilter)}</select></header>
            <ul class="admin-audit">${events.map(([user, type, target]) => `<li>${icon("tasks")}<div>${escape(user)} performed <strong>${escape(type)}</strong><small>Target: ${escape(target)}</small></div></li>`).join("")}</ul>`);
        }
        case 9:
          return card(`<h3>${icon("calendar")} Google Calendar Synchronization Monitor</h3>
            ${this.hrStats([
              ["Connected users", "0"],
              ["Today's meetings", "0"],
              ["Pending review", "0"],
              ["Failed syncs", "0"],
              ["Success rate", "100%"],
              ["Avg AI confidence", "0%"],
            ])}
            <p class="admin-notice"><strong>Background sync status</strong> · No runs yet in the sample workspace.</p>
            <h4>Connected Salespeople (0)</h4>${this.adminEmptyTable(["Name", "CRM email", "Google Calendar account", "Connected at"], "No salesperson has connected a Google Calendar yet.")}
            <h4>Failed/Pending Meetings (0)</h4>${this.adminEmptyTable(["Lead", "Salesperson", "Meeting date &amp; time", "Sync error", "Attempts", "Status"], "No pending or failed meetings.")}`);
        case 10:
          return card(
            form(
              "gateways",
              `${heading}<p>Configure sample online payment gateways for lead payments.</p>
            <section class="settings-card"><label>Webhook Base URL <small>Public base URL for payment status updates</small>
            <input class="field" type="url" name="webhook" value="${escape(gateways.webhook)}" placeholder="https://api.example.test"></label></section>
            <div class="settings-options">${paymentProviders.map((provider) => adminSwitch("provider", provider, gateways.enabled.includes(provider), provider)).join("")}</div>`,
              "Save Changes",
            ),
          );
        case 11:
          return this.renderSessions();
      }
    }

    adminOptions(values, selected) {
      return values
        .map((item) => {
          const [value, label] = Array.isArray(item) ? item : [item, item];
          return `<option value="${escape(String(value))}" ${String(value) === selected ? "selected" : ""}>${escape(label)}</option>`;
        })
        .join("");
    }

    adminEmptyTable(headers, empty) {
      return `<div class="hr-scroll"><table><thead><tr>${headers.map((header) => `<th scope="col">${header}</th>`).join("")}</tr></thead>
        <tbody><tr><td colspan="${headers.length}" class="hr-empty">${empty}</td></tr></tbody></table></div>`;
    }

    renderPermissions(form) {
      const { roleMode, scope, roles, permissions, exemptions } = this.admin;
      const subject = this.permissionSubject();
      const locked = subject === "Super Admin" || subject === "Demo Admin";
      const modules = [
        "Dashboard",
        ...Array.from(
          this.shadowRoot.querySelectorAll(".nav-group [data-view]"),
          (button) => button.textContent.trim(),
        ),
        "Payroll",
        "Messages",
        "Settings",
        "Bizgenix Caller",
        "BizgenixScribe",
        "Bizgenix Dialer",
      ];
      const fixedOptions = locked ? "disabled" : "";
      const rules =
        permissions[JSON.stringify([roleMode, scope, subject])] ?? [];
      return `<header class="settings-header"><div><h3>${icon("users")} Permissions Management</h3><p>Configure demo access by role or individual user.</p></div>
        <div class="period">${["Roles", "Users"].map((mode) => `<button type="button" data-admin="role-mode" data-key="${mode}" aria-pressed="${roleMode === mode}">${mode}</button>`).join("")}</div></header>
        <div class="admin-permission-controls">
          <label>Department scope <select name="admin-scope" class="field">${this.adminOptions([["", "Global / No Department"], ...this.hr.departments.map(({ id, name }) => [id, name])], scope)}</select></label>
          <label>${roleMode === "Roles" ? "Select role" : "Select user"} <select name="admin-role" class="field">${this.adminOptions(roleMode === "Roles" ? roles : this.hr.employees.map(({ name }) => name), subject)}</select></label>
          ${roleMode === "Roles" ? '<button type="button" data-admin="create-role">+ Create Role</button>' : ""}
        </div>
        <p class="admin-notice">${locked ? "SUPER ADMIN always has full access. These permissions are shown for reference." : "Sample permission changes are saved for the selected role or user and department."}</p>
        ${(locked ? (_key, body) => body : form)(
          "permissions",
          modules
            .map(
              (module) => `<details class="admin-permission">
          <summary>${escape(module)}</summary><div class="admin-grid">${[
            "View",
            "Create",
            "Edit",
            "Delete",
            "Assign",
            "Manage",
            "Export",
          ]
            .map((action) => {
              const value = module + "|" + action;
              return `<label><input type="checkbox" name="permission" value="${escape(value)}" ${locked || rules.includes(value) ? "checked" : ""} ${fixedOptions}> ${action}</label>`;
            })
            .join("")}</div></details>`,
            )
            .join(""),
          "Save Permissions",
        )}
        <section class="settings-card admin-card"><h3>Monitoring Exemptions</h3>
          <p>${exemptions.length ? exemptions.map(escape).join(", ") : "Nobody is currently exempt from monitoring."}</p>
          <button type="button" data-admin="exemption">Manage Exemptions</button>
        </section>`;
    }

    permissionSubject() {
      return this.admin.roleMode === "Roles"
        ? this.admin.role
        : (this.admin.user ?? this.hr.employees[0]?.name ?? "");
    }

    renderScoring(form) {
      const s = this.admin.scoring;
      const fields = (items) =>
        `<div class="admin-grid">${items.map(([key, label, type]) => adminField(key, label, s[key], type)).join("")}</div>`;
      return `<h3>${icon("sprint")} Leaderboard Points</h3><p>Configure how monthly leaderboard scores are calculated.</p>
        <p class="admin-notice">Set a value to 0 to disable that component.</p>
        ${form(
          "scoring",
          `
          <section class="settings-card"><h4>Who’s counted (system roles)</h4><div class="settings-options">${scoringRoles.map((role) => adminSwitch("scoringRole", role, s.roles.includes(role), role)).join("")}</div></section>
          <section class="settings-card"><h4>Attendance</h4>${fields([
            ["present", "Points per present day"],
            ["punctual", "Punctuality bonus"],
            ["cutoff", "On-time check-in before", "time"],
            ["penalty", "Short-day penalty"],
          ])}</section>
          <section class="settings-card"><h4>Sprints (non-C2C teams)</h4>${adminSwitch("sprintEnabled", "Enable sprint scoring", s.sprintEnabled)}
            ${fields([
              ["sprint", "Points per completed sprint"],
              ["sprintBonus", "Sprint on-time bonus"],
              ["story", "Story point multiplier"],
            ])}</section>
          <section class="settings-card"><h4>Conversions &amp; Talk Time (C2C teams)</h4>${adminSwitch("callsEnabled", "Enable C2C scoring", s.callsEnabled)}
            ${fields([
              ["conversion", "Points per converted lead"],
              ["revenue", "Sales revenue points / ₹1000"],
              ["talk", "Talk-time points / hour"],
              ["meeting", "Points per completed meeting"],
            ])}
            ${adminSwitch("meetingEnabled", "Enable Google Meet scoring", s.meetingEnabled)}</section>`,
          "Save Scoring Rules",
        )}`;
    }

    renderTiming(form) {
      const t = this.admin.timing;
      const scopes =
        t.mode === 3
          ? this.hr.employees.map(({ name }) => name)
          : t.mode === 2
            ? this.hr.departments.flatMap(({ name }) =>
                scoringRoles.map((role) => name + " / " + role),
              )
            : this.hr.departments.map(({ name }) => name);
      const selected = t.mode
        ? scopes.includes(t.scope)
          ? t.scope
          : (scopes[0] ?? "")
        : "";
      const shift = t.shifts[JSON.stringify([t.mode, selected])] ?? {};
      const controls = `<div class="period">${timingModes
        .map(
          (mode, index) =>
            `<button type="button" data-admin="timing-mode" data-key="${index}" aria-pressed="${t.mode === index}">${mode}</button>`,
        )
        .join("")}</div>`;
      return `<h3>${icon("clock")} Work Timing</h3><p>Configure office hours and required daily hours.</p>${controls}
        ${t.mode ? `<label>Shift assignment <select class="field" name="admin-timing">${this.adminOptions(scopes, selected)}</select></label>` : ""}
        ${form(
          "timing",
          `<input type="hidden" name="shiftScope" value="${escape(selected)}">
          <section class="settings-card"><h4>${t.mode ? "Assigned shift" : "Company-wide shift"}</h4><div class="admin-grid">
            ${shiftFields.map(([key, label, value, type]) => adminField(key, label, shift[key] ?? value, type)).join("")}</div></section>
          <section class="settings-card"><h4>Idle &amp; away-from-desk (company-wide)</h4><div class="admin-grid">
            ${adminField("away", "Away notice (mins)", t.away)}${adminField("idle", "Daily idle allowance (mins)", t.idle)}${adminField("reminder", "Screen-share reminder (secs)", t.reminder)}</div>
            ${adminSwitch("countIdle", "Count unmonitored time as idle", t.countIdle)}</section>`,
          "Save Work Timing",
        )}`;
    }

    renderCallScoring(form) {
      const parameters = this.admin.parameterDraft ?? this.admin.parameters;
      const total = parameters.reduce((sum, row) => sum + row[4], 0);
      return `<h3>AI Call Scoring Parameters</h3><p>Set the Bad, Average and Good marks for each sample call scoring parameter.</p>
        ${form(
          "call-ai",
          `<div class="admin-notice"><output data-call-total aria-live="polite">Good marks must total 100 · ${total} / 100</output>
          <progress max="100" value="${total}" aria-label="Total Good marks"></progress></div>
          ${parameters
            .map(
              (
                [name, description, bad, avg, good],
                index,
              ) => `<section class="settings-card">
            <div class="settings-header"><h4>Parameter ${index + 1}</h4><button type="button" data-admin="remove-parameter" data-id="${index}" ${parameters.length === 1 ? "disabled" : ""}>Remove</button></div>
            <div class="admin-parameter">${adminField("parameter", "Name", name, "text")}${adminField("description", "What it means", description, "text")}
              ${adminField("bad", "Bad", bad)}${adminField("avg", "Avg", avg)}${adminField("good", "Good", good)}</div></section>`,
            )
            .join("")}
          <div><button type="button" data-admin="add-parameter" ${parameters.length >= 8 ? "disabled" : ""}>+ Add Parameter</button></div>`,
        )}
        <p class="admin-notice">Cold 0–34 · Warm 35–64 · Hot 65–99 · Converted 100</p>`;
    }

    renderSessions() {
      return `<h3>User Session &amp; Presence Audit</h3><p class="meta">Review active members and past sessions in the sample workspace.</p>
        <div class="admin-session-grid">
          <section class="settings-card"><h3>Active Persons</h3><p>Currently logged-in sample members.</p>
            ${this.hrTable(["User", "Device info", "Duration", "Status", "Actions"], [["Demo Admin", "Windows PC", "3h 8m", "Online", "Protected"]], "")}</section>
          <section class="settings-card"><header class="settings-header"><h3>Session History</h3><button type="button" data-admin="clear-sessions" ${this.admin.sessions.length ? "" : "disabled"}>Clear All</button></header>
            <div class="admin-grid"><input class="field" type="search" name="session-search" aria-label="Search person or email" placeholder="Search person or email" value="${escape(this.admin.sessionSearch)}">
            <input class="field" type="date" name="session-date" aria-label="Session date" value="${this.admin.sessionDate}"></div>
            <div class="admin-session-history"></div></section>
        </div>`;
    }

    renderSessionHistory() {
      const { sessions, sessionSearch, sessionDate } = this.admin;
      const query = sessionSearch.trim().toLowerCase();
      const filtered = sessions.filter(
        ({ name, email, day }) =>
          (!sessionDate || day === sessionDate) &&
          (name + " " + email).toLowerCase().includes(query),
      );
      const pageCount = Math.max(1, Math.ceil(filtered.length / 8));
      const page = Math.max(0, Math.min(pageCount - 1, this.admin.sessionPage));
      this.admin.sessionPage = page;
      const rows = filtered
        .slice(page * 8, (page + 1) * 8)
        .map(({ id, name, email, device, day }) => [
          `${name}<br><small>${email}</small>`,
          device,
          "21 Nov, 05:15 pm",
          day + " 03:14 pm",
          "93h 58m",
          `<button type="button" data-admin="delete-session" data-id="${id}" aria-label="Delete session for ${name}">Delete</button>`,
        ]);
      this.shadowRoot.querySelector(".admin-session-history").innerHTML =
        this.hrTable(
          [
            "User",
            "Device info",
            "Logged in",
            "Logged out",
            "Duration",
            "Actions",
          ],
          rows,
          "No matching sample sessions.",
        ) +
        `<footer class="settings-header"><span>Showing page ${page + 1} of ${pageCount}</span><div class="period">
          <button type="button" data-admin="session-page" data-key="-1" ${page === 0 ? "disabled" : ""}>Prev</button>
          <button type="button" data-admin="session-page" data-key="1" ${page + 1 === pageCount ? "disabled" : ""}>Next</button></div></footer>`;
    }

    changeAdminControl(name, value) {
      const admin = this.admin;
      if (name === "session-date") {
        admin.sessionDate = value;
        admin.sessionPage = 0;
        this.renderSessionHistory();
        return;
      }
      if (name === "admin-audit") admin.auditFilter = value;
      else if (name === "admin-scope") admin.scope = value;
      else if (name === "admin-role") {
        if (admin.roleMode === "Roles") admin.role = value;
        else admin.user = value;
      } else if (name === "admin-timing") admin.timing.scope = value;
      else return;
      this.render();
      this.shadowRoot.querySelector(`[name="${name}"]`)?.focus();
    }

    adminAction(button) {
      const { admin: action, key, id } = button.dataset;
      const admin = this.admin;
      if (action === "export") {
        this.downloadCsv(
          "sample-crm-leads.csv",
          [
            "Company",
            "Source",
            "Stage",
            "Product Enquiry",
            "Deal Value (INR)",
            "Follow-up",
          ],
          this.leads.map((lead) => [
            lead.name,
            lead.source,
            stages[lead.stage],
            lead.product?.name ?? "",
            lead.amount ?? "",
            lead.followup,
          ]),
        );
        this.shadowRoot.querySelector(".helper").textContent =
          "Sample leads CSV downloaded.";
        return;
      }
      if (action === "session-page") {
        admin.sessionPage += Number(key);
        this.renderSessionHistory();
        this.shadowRoot
          .querySelector(
            ".admin-session-history button[data-admin='session-page']:not(:disabled)",
          )
          ?.focus();
        return;
      }
      if (
        action === "clear-sessions" ||
        action === "create-role" ||
        action === "exemption"
      ) {
        this.openAdminDialog(action);
        return;
      }
      if (action === "remove-product")
        admin.catalog = admin.catalog.filter((item) => item.id !== Number(id));
      else if (action === "role-mode") admin.roleMode = key;
      else if (action === "timing-mode") admin.timing.mode = Number(key);
      else if (action === "delete-session")
        admin.sessions = admin.sessions.filter(
          (item) => item.id !== Number(id),
        );
      else if (action === "add-parameter" || action === "remove-parameter") {
        const parameters = this.callParameters(button.form);
        if (action === "add-parameter" && parameters.length < 8)
          parameters.push(["", "", 0, 0, 0]);
        if (action === "remove-parameter" && parameters.length > 1)
          parameters.splice(Number(id), 1);
        admin.parameterDraft = parameters;
      }
      this.render(
        action === "remove-product"
          ? "Product removed from new enquiries."
          : undefined,
      );
      if (key !== undefined)
        this.shadowRoot
          .querySelector(`[data-admin="${action}"][data-key="${key}"]`)
          ?.focus();
    }

    openAdminDialog(action) {
      const dialog = this.shadowRoot.querySelector(".admin-dialog");
      const title = {
        "create-role": "Create Role",
        exemption: "Monitoring Exemptions",
        "clear-sessions": "Clear Sample Session History",
      }[action];
      const body = {
        "create-role":
          '<label>Role name<input class="field" name="roleName" maxlength="40" required></label>',
        exemption: this.hr.employees
          .filter(({ role }) => role !== "Super Admin")
          .map(({ name }) =>
            adminSwitch(
              "exemption",
              name,
              this.admin.exemptions.includes(name),
              name,
            ),
          )
          .join(""),
        "clear-sessions":
          "<p>Clear all records from the sample session history?</p>",
      }[action];
      dialog.innerHTML = `<form data-admin-form="${action}"><h3 id="admin-dialog-title">${title}</h3>${body}
        <div class="actions"><button type="button" data-admin-dismiss>Cancel</button><button type="submit" class="primary">${action === "clear-sessions" ? "Clear All" : "Save"}</button></div></form>`;
      dialog.querySelector("[data-admin-dismiss]").onclick = () =>
        dialog.close();
      dialog
        .querySelector("form")
        .addEventListener("submit", (event) => this.saveAdmin(event));
      dialog.showModal();
    }

    callParameters(form) {
      const data = new FormData(form);
      const values = ["description", "bad", "avg", "good"].map((key) =>
        data.getAll(key),
      );
      return data
        .getAll("parameter")
        .map((name, index) => [
          name.trim(),
          values[0][index].trim(),
          ...values.slice(1).map((column) => Number(column[index])),
        ]);
    }

    updateCallTotal(form) {
      const total = this.callParameters(form).reduce(
        (sum, row) => sum + row[4],
        0,
      );
      form.querySelector("[data-call-total]").textContent =
        `Good marks must total 100 · ${total} / 100`;
      form.querySelector("progress").value = total;
      form.querySelector("[name=good]").setCustomValidity("");
    }

    saveAdmin(event) {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      const get = (key) => String(data.get(key) ?? "").trim();
      const number = (key) => Number(get(key));
      const admin = this.admin;
      const kind = form.dataset.adminForm;
      const reject = (field, message) => {
        const input = form.querySelector(`[name="${field}"]`);
        input.setCustomValidity(message);
        input.reportValidity();
        input.addEventListener("input", () => input.setCustomValidity(""), {
          once: true,
        });
      };
      if (kind === "catalog") {
        const name = get("productName");
        if (
          !name ||
          admin.catalog.some(
            (item) => item.name.toLowerCase() === name.toLowerCase(),
          )
        )
          return reject("productName", "Enter a unique product name.");
        admin.catalog.push({
          id: admin.nextProduct++,
          name,
          price: number("price"),
        });
      } else if (kind === "gateways") {
        admin.gateways = {
          webhook: get("webhook"),
          enabled: data.getAll("provider"),
        };
      } else if (kind === "calls") {
        admin.callSettings = { mode: get("mode"), routing: get("routing") };
      } else if (kind === "create-role") {
        const name = get("roleName");
        if (
          !name ||
          admin.roles.some((role) => role.toLowerCase() === name.toLowerCase())
        )
          return reject("roleName", "Enter a unique role name.");
        admin.roles.push(name);
        admin.role = name;
      } else if (kind === "permissions") {
        const subject = this.permissionSubject();
        if (subject === "Super Admin" || subject === "Demo Admin") return;
        admin.permissions[
          JSON.stringify([admin.roleMode, admin.scope, subject])
        ] = data.getAll("permission");
      } else if (kind === "exemption") {
        admin.exemptions = data.getAll("exemption");
      } else if (kind === "clear-sessions") {
        admin.sessions = [];
      } else if (kind === "timing") {
        const t = admin.timing;
        t.scope = get("shiftScope");
        t.shifts[JSON.stringify([t.mode, t.scope])] = Object.fromEntries(
          shiftFields.map(([key]) => [key, get(key)]),
        );
        for (const key of ["away", "idle", "reminder"]) t[key] = number(key);
        t.countIdle = data.has("countIdle");
      } else if (kind === "scoring") {
        const s = admin.scoring;
        for (const key of Object.keys(s)) {
          if (typeof s[key] === "number") s[key] = number(key);
          else if (typeof s[key] === "boolean") s[key] = data.has(key);
        }
        s.cutoff = get("cutoff");
        s.roles = data.getAll("scoringRole");
      } else if (kind === "call-ai") {
        const parameters = this.callParameters(form);
        if (parameters.reduce((sum, row) => sum + row[4], 0) !== 100)
          return reject("good", "Good marks must add up to 100.");
        if (parameters.some(([name]) => !name))
          return reject("parameter", "Enter a name for every parameter.");
        admin.parameters = parameters;
        delete admin.parameterDraft;
      }
      form.closest("dialog")?.close();
      admin.audit.unshift([
        "Demo Admin",
        "SETTINGS UPDATED",
        settingsTabs[this.settingsTab][0],
      ]);
      this.render(
        kind === "clear-sessions"
          ? "Sample session history cleared."
          : "Sample settings saved.",
      );
      this.shadowRoot
        .querySelector(`[data-settings="${this.settingsTab}"]`)
        ?.focus();
    }

    rememberSidebar() {
      try {
        localStorage.setItem(
          sidebarStorageKey,
          JSON.stringify([...this.hiddenSidebar]),
        );
        return true;
      } catch {
        return false;
      }
    }

    saveSidebar() {
      const root = this.shadowRoot;
      this.hiddenSidebar = new Set(
        Array.from(
          root.querySelectorAll(".settings-option input:not(:checked)"),
          (input) => input.name,
        ),
      );
      const stored = this.rememberSidebar();
      this.render(
        stored
          ? "Sidebar preferences saved."
          : "Sidebar preferences updated for this visit.",
      );
      root.querySelector('[data-settings="save"]')?.focus();
    }

    renderProducts(content) {
      const voice = this.view === "productVoice";
      const state = this.products;
      const active = voice ? state.voiceTab : state.chatTab;
      const tabs = voice ? voiceTabs : chatTabs;
      const assistants = voice ? state.voiceAssistants : state.chatAssistants;
      const campaigns = voice ? state.voiceCampaigns : state.chatCampaigns;
      const table = (title, headers, rows, empty) =>
        `<section class="panel product-section" aria-label="${title}"><h3>${title}</h3>${this.hrTable(headers, rows, empty)}</section>`;
      const action = (key, label) =>
        `<button type="button" class="primary" data-product="${key}">${label}</button>`;
      const top = `<div class="product-view-header">${voice ? `<div class="product-brand"><span>${icon("voice")}</span><div><h3>Voice Agents</h3><p>AI Voice Suite</p></div></div>` : ""}
        <nav class="product-tabs" aria-label="${voice ? "Voice Agents" : "BizgenixChat"} views">${tabs
          .map(
            (tab) =>
              `<button type="button" data-product="tab" data-key="${escape(tab)}" aria-pressed="${tab === active}">${escape(tab)}</button>`,
          )
          .join("")}</nav></div>`;
      let body;
      if (voice && active === "Overview") {
        body = `<div class="product-voice-overview"><h3>Overview Dashboard</h3><p class="meta">Sample usage metrics and system status.</p>
          <div class="product-metrics">${[
            ["Total Assistants", assistants.length],
            ["Active Numbers", state.numbers.length],
            ["Total Calls", state.calls.length],
            ["System Status", "Demo ready"],
          ]
            .map(
              ([label, value]) =>
                `<article class="panel"><span>${label}</span><strong>${value}</strong></article>`,
            )
            .join("")}</div></div>`;
      } else if (!voice && active === "Overview") {
        const open = state.conversation?.open ? 1 : 0;
        const complete = campaigns.filter(
          (campaign) => campaign.status !== "Draft",
        ).length;
        body = `<div class="panel-head"><div><h3>Overview</h3><p class="meta">Monitor sample WhatsApp performance and analytics</p></div>
          <button type="button" data-product="refresh">Refresh</button></div>
          <div class="product-metrics">${[
            ["Messages Sent", state.messages, "Simulated messages"],
            [
              "Active Assistants",
              assistants.filter((item) => item.active).length,
              "Configured & active",
            ],
            ["Total Campaigns", campaigns.length, complete + " simulated"],
            [
              "Open Conversations",
              open,
              (state.conversation ? 1 : 0) + " total",
            ],
          ]
            .map(
              ([label, value, hint]) =>
                `<article class="panel"><span>${label}</span><strong>${value}</strong><small>${hint}</small></article>`,
            )
            .join("")}</div>
          <div class="product-split"><section class="panel product-section"><h3>Campaign Activity</h3><p class="meta">Sample messages over the last 7 days</p>
            <div class="product-chart" aria-label="Sample messages by day">${[
              "Thu",
              "Fri",
              "Sat",
              "Sun",
              "Mon",
              "Tue",
              "Wed",
            ]
              .map(
                (day) =>
                  `<div>${day === "Wed" && state.messages ? `<meter max="${state.messages}" value="${state.messages}" aria-label="${state.messages} demo messages on Wednesday"></meter>` : ""}<small>${day}</small></div>`,
              )
              .join("")}</div></section>
            <section class="panel product-section"><h3>System Status</h3><p class="meta">Sample service health</p><ul class="queue">${[
              ["Database", true],
              ["Meta Graph API", state.chatSetup],
              ["Webhook Listener", state.chatSetup],
              ["Campaign Engine", true],
            ]
              .map(
                ([label, status]) =>
                  `<li class="row"><span>${label}</span><span class="source-state">${status ? "Demo ready" : "Disconnected"}</span></li>`,
              )
              .join("")}</ul></section></div>
          <div class="product-split product-split-even"><section class="panel product-section"><h3>Quick Stats</h3>${this.hrStats(
            [
              ["Total Conversations", state.conversation ? 1 : 0],
              ["Open Chats", open, "blue"],
              ["Messages Sent", state.messages, "purple"],
              ["Failed Deliveries", 0, "red"],
            ],
          )}</section>
            ${table(
              "Recent Campaigns",
              ["Campaign", "Status"],
              campaigns.map((item) => [escape(item.name), item.status]),
              "No campaigns yet.",
            )}</div>`;
      } else if (active === "Assistants") {
        body = `<div class="panel-head"><h3>Assistants</h3>${action("assistant", "+ New Assistant")}</div>${table(
          "Configured Assistants",
          ["Name", "Purpose", "Status", "Actions"],
          assistants.map((item, index) => [
            escape(item.name),
            escape(item.purpose),
            item.active ? "Active" : "Inactive",
            `<button type="button" data-product="toggle-assistant" data-key="${index}">${item.active ? "Deactivate" : "Activate"}</button>`,
          ]),
          "No sample assistants configured.",
        )}`;
      } else if (voice && active === "Phone Numbers") {
        body = `<div class="panel-head"><h3>Phone Numbers</h3>${action("line", "+ Add Sample Line")}</div>${table(
          "Sample Lines",
          ["Label", "Number", "Assistant"],
          state.numbers.map((line) => [
            escape(line.label),
            line.number,
            escape(line.assistant || "Unassigned"),
          ]),
          "No sample lines.",
        )}`;
      } else if (voice && active === "Call Logs") {
        body = `<div class="panel-head"><h3>Call Logs</h3><button type="button" class="primary" data-product="call" ${assistants.some((item) => item.active) ? "" : "disabled"}>Simulate Call</button></div>${table(
          "Sample Calls",
          ["Assistant", "Call", "Outcome"],
          state.calls.map((call) => [
            escape(call.assistant),
            escape(call.label),
            call.outcome,
          ]),
          "No sample calls yet.",
        )}`;
      } else if (active === "Bulk Campaigns" || active === "WA Campaigns") {
        body = `<div class="panel-head"><h3>${active}</h3>${action("campaign", "+ New Campaign")}</div>${table(
          "Sample Campaigns",
          ["Campaign", "Sample Recipients", "Status", "Actions"],
          campaigns.map((row, index) => [
            escape(row.name),
            row.recipients,
            row.status,
            row.status === "Draft"
              ? `<button type="button" data-product="run-campaign" data-key="${index}">Simulate Campaign</button>`
              : "—",
          ]),
          "No sample campaigns yet.",
        )}`;
      } else if (active === "Inbox") {
        const chat = state.conversation;
        body = `<div class="panel-head"><h3>Inbox</h3>${chat ? "" : action("load-conversation", "Load Sample Conversation")}</div>
          <section class="panel product-section" aria-label="Sample inbox">${
            chat
              ? `
            <div class="panel-head"><h3>Sample Website Enquiry</h3><button type="button" data-product="toggle-conversation">${chat.open ? "Close Conversation" : "Reopen Conversation"}</button></div>
            <ul class="queue product-messages">${chat.entries.map((entry) => `<li data-side="${entry.side}">${escape(entry.text)}</li>`).join("")}</ul>
            ${chat.open ? `<form class="product-form product-reply" data-kind="reply"><label>Sample reply <input class="field" name="body" maxlength="240" required></label><button type="submit" class="primary">Send Demo Reply</button></form>` : ""}`
              : '<p class="empty">No conversations yet. Load a sample conversation to try Inbox.</p>'
          }</section>`;
      } else if (active === "Templates") {
        body = `<div class="panel-head"><h3>Templates</h3>${action("template", "+ New Template")}</div>${table(
          "Sample Message Templates",
          ["Template", "Message"],
          state.templates.map((item) => [escape(item.name), escape(item.body)]),
          "No sample templates.",
        )}`;
      } else if (active === "Products & Catalog") {
        body = `<div class="panel-head"><h3>Products &amp; Catalog</h3>${action("catalog", "+ Add Sample Product")}</div>${table(
          "Sample Catalog",
          ["Product", "Status"],
          state.catalog.map((item) => [escape(item.name), item.status]),
          "No sample products.",
        )}`;
      } else if (active === "WA Settings") {
        body = `<section class="panel product-section"><h3>WA Settings</h3><p class="meta">Preview the connection state without a real account.</p>
          <p>${state.chatSetup ? "Sample WhatsApp account connected" : "Sample account not connected"}</p>
          ${action("chat-setup", state.chatSetup ? "Disconnect Sample Account" : "Connect Sample Account")}</section>`;
      } else if (active === "Tools") {
        body = `<section class="panel product-section"><h3>Tools</h3><p class="meta">Check the sample WhatsApp setup state.</p>
          ${action("check-setup", "Check Demo Setup")}</section>`;
      } else {
        const description = {
          "Flow Templates": "No example flows are configured.",
          Orders: "No sample orders yet.",
          Forms: "No sample forms yet.",
        }[active];
        body = `<section class="panel product-section"><h3>${active}</h3><p class="empty">${description}</p></section>`;
      }
      content.innerHTML = top + `<div class="product-content">${body}</div>`;
    }

    productAction(action, key) {
      const state = this.products;
      const voice = this.view === "productVoice";
      const assistants = voice ? state.voiceAssistants : state.chatAssistants;
      const campaigns = voice ? state.voiceCampaigns : state.chatCampaigns;
      const dialog = this.shadowRoot.querySelector(".product-dialog");
      if (action === "close") {
        dialog.close();
        return;
      }
      if (action === "tab") {
        state[voice ? "voiceTab" : "chatTab"] = key;
        this.render();
        [...this.shadowRoot.querySelectorAll('[data-product="tab"]')]
          .find((item) => item.dataset.key === key)
          ?.focus();
        return;
      }
      let message;
      if (action === "refresh") {
        message = "Sample dashboard refreshed.";
      } else if (action === "chat-setup") {
        state.chatSetup = !state.chatSetup;
        message = state.chatSetup
          ? "Sample account connected."
          : "Sample account disconnected.";
      } else if (action === "check-setup") {
        message = state.chatSetup
          ? "Sample WhatsApp setup is ready."
          : "Sample account is disconnected. Open WA Settings.";
      } else if (action === "toggle-assistant" && assistants[Number(key)]) {
        assistants[Number(key)].active = !assistants[Number(key)].active;
        message = "Sample assistant status updated.";
      } else if (
        action === "run-campaign" &&
        campaigns[Number(key)]?.status === "Draft"
      ) {
        const item = campaigns[Number(key)];
        item.status = "Simulated";
        if (!voice) state.messages += item.recipients;
        else
          for (let index = 0; index < item.recipients; index++)
            state.calls.push({
              assistant: "Demo campaign",
              label: item.name + " · Recipient " + (index + 1),
              outcome: "Demo completed",
            });
        message = "Sample campaign simulated.";
      } else if (action === "load-conversation" && !state.conversation) {
        state.conversation = {
          open: true,
          entries: [
            {
              side: "inbound",
              text: "Hi, I'd like to learn about Bizgenix CRM.",
            },
          ],
        };
        message = "Sample conversation loaded.";
      } else if (action === "toggle-conversation" && state.conversation) {
        state.conversation.open = !state.conversation.open;
        message = state.conversation.open
          ? "Sample conversation reopened."
          : "Sample conversation closed.";
      }
      if (message) {
        this.render(message);
        return;
      }
      const controls = {
        assistant: [
          "New Assistant",
          '<label>Name <input class="field" name="name" maxlength="65" required></label><label>Purpose <input class="field" name="body" maxlength="120" required></label>',
        ],
        line: [
          "Add Sample Line",
          `<label>Line Label <input class="field" name="name" maxlength="65" required></label>
          <label>Assistant <select class="field" name="assistant">${option("Unassigned", "")}${assistants.map((item, index) => option(escape(item.name), index)).join("")}</select></label>`,
        ],
        call: [
          "Simulate Call",
          `<label>Assistant <select class="field" name="assistant" required>${assistants.map((item, index) => (item.active ? option(escape(item.name), index) : "")).join("")}</select></label>`,
        ],
        campaign: [
          "New Sample Campaign",
          '<label>Campaign Name <input class="field" name="name" maxlength="65" required></label><label>Sample Recipients <input class="field" name="count" type="number" min="1" max="20" value="3" required></label>',
        ],
        template: [
          "New Message Template",
          '<label>Template Name <input class="field" name="name" maxlength="65" required></label><label>Message <textarea class="field" name="body" rows="4" maxlength="240" required></textarea></label>',
        ],
        catalog: [
          "Add Sample Product",
          '<label>Product Name <input class="field" name="name" maxlength="65" required></label>',
        ],
      };
      if (!Object.hasOwn(controls, action)) return;
      const [title, fields] = controls[action];
      dialog.innerHTML = `<form class="product-form" data-kind="${action}"><h3 id="product-dialog-title">${title}</h3>${fields}
        <p class="meta">Sample workspace only.</p><div class="actions"><button type="button" data-product="close">Cancel</button>
        <button type="submit" class="primary">${action === "call" ? "Add Sample Call Log" : "Save"}</button></div></form>`;
      dialog.showModal();
    }

    saveProduct(event) {
      event.preventDefault();
      const form = event.target;
      const data = new FormData(form);
      const kind = form.dataset.kind;
      const name = String(data.get("name") ?? "").trim();
      const body = String(data.get("body") ?? "").trim();
      const state = this.products;
      const voice = this.view === "productVoice";
      const assistants = voice ? state.voiceAssistants : state.chatAssistants;
      if (data.has("name") && !name) {
        form.elements.name.focus();
        return;
      }
      if (data.has("body") && !body) {
        form.elements.body.focus();
        return;
      }
      const assistant = data.get("assistant")
        ? assistants[Number(data.get("assistant"))]
        : null;
      let message;
      if (kind === "assistant") {
        assistants.push({ name, purpose: body, active: true });
        message = "Sample assistant saved.";
      } else if (kind === "line") {
        state.numbers.push({
          label: name,
          number:
            "Sample line " + String(state.numbers.length + 1).padStart(2, "0"),
          assistant: assistant?.name ?? "",
        });
        message = "Sample line saved.";
      } else if (kind === "call" && assistant?.active) {
        state.calls.unshift({
          assistant: assistant.name,
          label: "Sample test call",
          outcome: "Demo completed",
        });
        message = "Sample call log added.";
      } else if (kind === "campaign") {
        const recipients = Number(data.get("count"));
        if (!Number.isInteger(recipients) || recipients < 1 || recipients > 20)
          return;
        (voice ? state.voiceCampaigns : state.chatCampaigns).push({
          name,
          recipients,
          status: "Draft",
        });
        message = "Sample campaign saved.";
      } else if (kind === "template") {
        state.templates.push({ name, body });
        message = "Sample template saved.";
      } else if (kind === "catalog") {
        state.catalog.push({ name, status: "Sample product" });
        message = "Sample product saved.";
      } else if (kind === "reply" && state.conversation?.open) {
        state.conversation.entries.push({ side: "outbound", text: body });
        state.messages++;
        message = "Sample reply added to Inbox.";
      } else return;
      this.shadowRoot.querySelector(".product-dialog").close();
      this.render(message);
    }

    renderPhone(content) {
      const { activated, fasterq, extensions, logs } = this.telephony;
      if (this.view === "bizCall") {
        if (!activated) {
          content.innerHTML = `<section class="phone-hero" aria-label="Activate Bizgenix Call">
            <span class="phone-flag">Dedicated Telephony &amp; Click-to-Call</span>
            <h3>Activate Bizgenix Call</h3>
            <p>Enable one-click calling from your CRM leads, assign agent extensions and review call activity.</p>
            <ul>${[
              "Dedicated TeleCMI Agent Extensions",
              "Wallet-Based Billing",
              "Automatic Call Recording & Logs",
              "Agent Management",
            ]
              .map((label) => `<li>${icon("check")}${label}</li>`)
              .join("")}</ul>
            <button type="button" class="primary phone-activate" data-phone="activate">${icon("clock")} Activate Bizgenix Call</button>
            <p class="phone-note">Demo activation only.</p>
          </section>`;
          return;
        }
        content.innerHTML = `
          <section class="panel row phone-panel"><div><h3>Agent Management</h3><p class="meta">Bizgenix Call · Demo active</p></div><button type="button" class="primary" data-phone="extension">Assign Extension</button></section>
          <section class="panel phone-panel" aria-label="Agent Extensions"><h3>Agent Extensions</h3>
            ${this.hrTable(
              ["Agent", "Extension", "Actions"],
              extensions.map(({ agent, extension }) => [
                team[agent].name,
                escape(extension),
                `<button type="button" data-phone="call" data-agent="${agent}">Simulate Call</button>`,
              ]),
              "No extensions assigned yet.",
            )}</section>
          <section class="panel phone-panel" aria-label="Call Logs"><h3>Call Logs</h3>
            ${this.hrTable(
              ["Agent", "Extension", "Lead", "Outcome"],
              logs.map(({ agent, extension, lead }) => [
                team[agent].name,
                escape(extension),
                escape(lead),
                "Demo completed",
              ]),
              "No sample calls yet.",
            )}</section>`;
        return;
      }
      content.innerHTML = `
        <section class="panel row fasterq-heading"><div><span class="phone-kicker">Call Analytics <b>Beta</b></span>
          <h3>FasterQ</h3><p class="meta">SIM card call analytics &amp; agent performance</p></div>
          <span class="phone-state" data-enabled="${fasterq}">${fasterq ? "Demo Connected" : "Not Connected"}</span>
          <button type="button" class="primary" data-phone="integration">API Integration</button></section>
        ${
          fasterq
            ? `<section class="panel phone-panel" aria-label="FasterQ Demo Analytics"><div class="panel-head"><div><h3>FasterQ Demo Analytics</h3><p class="meta">Example call activity and agent performance.</p></div>
          <button type="button" data-phone="disconnect">Disconnect Demo</button></div>
          ${this.hrStats([
            ["Total Calls", 4],
            ["Answered", 3],
            ["Talk Time", "12 min", "blue"],
          ])}
          ${this.hrTable(
            ["Agent", "Calls", "Answered", "Talk Time"],
            [
              [team[0].name, 2, 2, "6 min"],
              [team[1].name, 2, 1, "6 min"],
            ],
            "",
          )}
          <p class="meta">Sample call records. Recording playback is unavailable in this preview.</p></section>`
            : `
          <section class="panel fasterq-empty" aria-label="FasterQ connection"><span class="fasterq-icon" aria-hidden="true">${icon("sprint")}</span>
            <h3>FasterQ Not Connected</h3><p>Connect a sample account to preview SIM card call analytics and agent performance.</p>
            <button type="button" class="primary" data-phone="integration">Connect FasterQ</button></section>`
        }`;
    }

    phoneAction(action, button) {
      const dialog = this.shadowRoot.querySelector(".phone-dialog");
      if (action === "close") {
        dialog.close();
        return;
      }
      if (action === "key-visibility") {
        const input = dialog.querySelector("[name=demo-key]");
        const visible = input.type === "password";
        input.type = visible ? "text" : "password";
        button.textContent = visible ? "Hide" : "Show";
        button.setAttribute("aria-pressed", String(visible));
        return;
      }
      if (action === "disconnect") {
        this.telephony.fasterq = false;
        this.render("FasterQ sample account disconnected.");
        return;
      }
      let title;
      let fields;
      let submit;
      if (action === "activate") {
        title = "Activate Bizgenix Call";
        fields =
          '<p>Try agent extensions and simulated call logs in this workspace.</p><p class="meta">Demo activation uses no telephony provider, phone numbers or wallet balance.</p>';
        submit = "Activate Demo";
      } else if (action === "integration") {
        title = "FasterQ Integration";
        fields = `<div class="phone-instructions"><strong>Demo API key</strong><p>The key below is a fixed sample. Select Connect to view mock call analytics.</p></div>
          <label>FasterQ API Key <span class="phone-key-field"><input class="field" type="password" name="demo-key" value="fasterq-demo-key" readonly>
            <button type="button" data-phone="key-visibility" aria-label="Toggle demo key visibility" aria-pressed="false">Show</button></span></label>`;
        submit = "Connect";
      } else if (action === "extension") {
        title = "Assign Extension";
        fields = `<label>Agent <select class="field" name="agent">${team.map(({ name }, index) => option(name, index)).join("")}</select></label>
          <label>Sample Extension <input class="field" name="extension" inputmode="numeric" pattern="[0-9]{3,5}" maxlength="5" placeholder="e.g. 101" required></label>`;
        submit = "Save Extension";
      } else if (action === "call") {
        const assigned = this.telephony.extensions.find(
          ({ agent }) => agent === Number(button.dataset.agent),
        );
        if (!assigned) return;
        title = "Simulate Call";
        fields = `<p>${team[assigned.agent].name} · Extension ${escape(assigned.extension)}</p>
          <input type="hidden" name="agent" value="${assigned.agent}">
          <label>Sample Lead <select class="field" name="lead">${this.leads
            .filter((lead) => !lead.importKey)
            .map((lead) => option(escape(lead.name), lead.id))
            .join("")}</select></label>`;
        submit = "Add Sample Call Log";
      } else return;
      dialog.innerHTML = `<form class="phone-form" data-kind="${action}">
        <header><h3 id="phone-dialog-title">${title}</h3><button type="button" data-phone="close" aria-label="Close telephony dialog">×</button></header>
        <div>${fields}<button type="submit" class="primary">${submit}</button></div>
      </form>`;
      dialog.showModal();
    }

    savePhone(event) {
      event.preventDefault();
      const form = event.target;
      const data = new FormData(form);
      const { kind } = form.dataset;
      let message;
      if (kind === "activate") {
        this.telephony.activated = true;
        message = "Bizgenix Call demo activated.";
      } else if (kind === "integration") {
        this.telephony.fasterq = true;
        message = "FasterQ sample account connected.";
      } else if (kind === "extension") {
        const agent = Number(data.get("agent"));
        const extension = String(data.get("extension"));
        if (!team[agent] || !/^[0-9]{3,5}$/.test(extension)) return;
        if (
          this.telephony.extensions.some(
            (item) => item.extension === extension && item.agent !== agent,
          )
        ) {
          const field = form.elements.extension;
          field.setCustomValidity("This sample extension is already assigned.");
          field.reportValidity();
          return;
        }
        const current = this.telephony.extensions.find(
          (item) => item.agent === agent,
        );
        if (current) current.extension = extension;
        else this.telephony.extensions.push({ agent, extension });
        message = "Sample extension assigned.";
      } else if (kind === "call") {
        const assigned = this.telephony.extensions.find(
          ({ agent }) => agent === Number(data.get("agent")),
        );
        const lead = this.leads.find(
          (item) => item.id === Number(data.get("lead")) && !item.importKey,
        );
        if (!assigned || !lead) return;
        this.telephony.logs.unshift({ ...assigned, lead: lead.name });
        message = "Sample call log added.";
      } else return;
      this.shadowRoot.querySelector(".phone-dialog").close();
      this.render(message);
    }

    renderAccounts(content) {
      const {
        company,
        invoices,
        slas,
        templates,
        signature,
        signatureMode,
        search,
        invoiceTab,
        consolidated,
      } = this.accounts;
      const billing = this.view === "invoices";
      const heading = this.shadowRoot.querySelector(".heading");
      heading.insertAdjacentHTML(
        "beforeend",
        `<div class="work-actions">
        <button type="button" data-account="company">My Company</button>
        <button type="button" class="primary" data-account="${billing ? "new-invoice" : "new-sla"}">+ ${billing ? "New Invoice" : "New SLA"}</button>
      </div>`,
      );
      const companyBar = `<div class="panel row account-company"><div><strong>${escape(company.name)}</strong><p class="meta">GSTIN: ${escape(company.gstin || "—")}</p></div>
        <button type="button" data-account="company" aria-label="Edit company details">Edit</button></div>`;
      if (billing) {
        const gross = invoices.reduce((sum, row) => sum + row.total, 0);
        const paid = invoices.reduce((sum, row) => sum + row.paid, 0);
        const clients = [
          ...new Map(
            invoices.map((row) => [row.client.toLowerCase(), row.client]),
          ).values(),
        ];
        const statusOf = (row) =>
          row.paid >= row.total && row.total > 0
            ? "Paid"
            : row.paid > 0
              ? "Partial"
              : row.status;
        const details = `<div class="account-invoice-tabs"><div class="period">${[
          "Clients",
          "All Invoices",
        ]
          .map(
            (tab) => `
          <button type="button" data-account="invoice-tab" data-key="${tab}" aria-pressed="${invoiceTab === tab}">${tab}</button>`,
          )
          .join("")}</div>
          <button type="button" data-account="consolidated" aria-pressed="${consolidated}">Consolidated Invoice (${consolidated ? "On" : "Off"})</button></div>`;
        const table = !invoices.length
          ? `<div class="panel account-empty"><strong>${invoiceTab === "Clients" ? "No clients yet" : "No invoices yet"}</strong>
          <p>Create your first sample invoice to get started.</p><button type="button" class="primary" data-account="new-invoice">New Invoice</button></div>`
          : `<section class="panel" aria-label="${invoiceTab === "Clients" ? "Clients" : "All Invoices"}">${
              invoiceTab === "Clients" || consolidated
                ? this.hrTable(
                    [
                      "Client",
                      "Invoices",
                      "Total Invoiced",
                      "Amount Received",
                      "Outstanding",
                    ],
                    clients.map((name) => {
                      const related = invoices.filter(
                        (invoice) =>
                          invoice.client.toLowerCase() === name.toLowerCase(),
                      );
                      const total = related.reduce(
                        (sum, invoice) => sum + invoice.total,
                        0,
                      );
                      const received = related.reduce(
                        (sum, invoice) => sum + invoice.paid,
                        0,
                      );
                      return [
                        escape(name),
                        related.length,
                        billFormat(total),
                        billFormat(received),
                        billFormat(total - received),
                      ];
                    }),
                    "No clients found.",
                  )
                : this.hrTable(
                    ["Invoice", "Client", "Date", "Total", "Status", "Actions"],
                    invoices.map((row) => [
                      escape(row.number),
                      escape(row.client),
                      row.date,
                      billFormat(row.total),
                      statusOf(row),
                      `<div class="hr-actions"><button type="button" data-account="invoice-detail" data-key="${row.id}" aria-label="View invoice ${escape(row.number)}">View</button>
                ${row.paid < row.total ? `<button type="button" data-account="payment" data-key="${row.id}" aria-label="Record sample payment for ${escape(row.number)}">Record Payment</button>` : ""}</div>`,
                    ]),
                    "No invoices found.",
                  )
            }</section>`;
        content.innerHTML =
          companyBar +
          this.hrStats([
            ["Total Clients", clients.length],
            ["Total Invoiced", billFormat(gross), "blue"],
            ["Amount Received", billFormat(paid)],
            ["Outstanding", billFormat(gross - paid), "amber"],
          ]) +
          details +
          table;
        return;
      }
      const count = (status) =>
        slas.filter((record) => record.status === status).length;
      content.innerHTML =
        companyBar +
        this.hrStats([
          ["Total SLAs", slas.length],
          ["Saved SLAs", count("Saved")],
          ["Awaiting Signature", count("Awaiting Signature"), "amber"],
          ["Fully Signed", count("Fully Signed")],
          [
            "Total Contract Value",
            billFormat(slas.reduce((sum, record) => sum + record.value, 0)),
            "blue",
          ],
        ]) +
        `
        <section class="panel account-block" aria-label="Provider Signature">
          <div class="panel-head"><div><h3>Provider Signature</h3><p class="meta">Sample provider mark for the SLA preview.</p></div>${signature ? '<span class="sample">Sample signature saved</span>' : ""}</div>
          <div class="period"><button type="button" data-account="signature-mode" data-key="draw" aria-pressed="${signatureMode === "draw"}">Draw</button>
            <button type="button" data-account="signature-mode" data-key="upload" aria-pressed="${signatureMode === "upload"}">Upload Image</button></div>
          ${
            signatureMode === "draw"
              ? `<canvas class="account-signature-pad" width="700" height="95" aria-label="Sample signature drawing pad"></canvas>`
              : '<label class="account-upload">Sample signature image <input type="file" name="account-file" accept="image/png,image/jpeg"></label>'
          }
          <div class="actions"><button type="button" data-account="clear-signature">Clear</button>
            <button type="button" data-account="save-signature" class="primary" disabled>Save Signature</button></div>
        </section>
        <section class="panel account-block" aria-label="SLA Templates"><div class="panel-head"><h3>SLA Templates</h3>
          <button type="button" class="primary" data-account="template">Upload Template</button></div>
          <p class="connect-notice">To edit a template: download, edit in Word, then upload the updated version.</p>
          ${
            templates.length
              ? `<ul class="queue">${templates
                  .map(
                    (
                      file,
                      index,
                    ) => `<li class="row"><strong>${escape(file.name)}</strong>
            <button type="button" data-account="download-template" data-key="${index}">Download</button></li>`,
                  )
                  .join("")}</ul>`
              : '<div class="account-empty"><strong>No templates yet</strong><p>Choose a sample .docx file to try template upload.</p></div>'
          }
        </section>
        <input class="field filter" type="search" name="sla-search" aria-label="Search SLA number or client" placeholder="Search SLA number or client...">
        <section class="panel account-block sla-records" aria-label="SLA Records"></section>`;
      content.querySelector("[name=sla-search]").value = search;
      this.setupSignaturePad(content.querySelector("canvas"));
      this.renderSlaRecords();
    }

    renderSlaRecords() {
      const query = this.accounts.search.trim().toLowerCase();
      const rows = this.accounts.slas.filter((record) =>
        [record.number, record.client].some((value) =>
          value.toLowerCase().includes(query),
        ),
      );
      this.shadowRoot.querySelector(".sla-records").innerHTML =
        `<div class="panel-head"><h3>SLA Records</h3><p class="meta">${rows.length} records</p></div>
        ${this.hrTable(
          [
            "SLA Number",
            "Client",
            "Agreement",
            "Contract Value",
            "Status",
            "Actions",
          ],
          rows.map((record) => [
            record.number,
            escape(record.client),
            escape(record.title),
            billFormat(record.value),
            record.status,
            `<div class="hr-actions"><button type="button" data-account="sla-detail" data-key="${record.id}" aria-label="View SLA ${record.number}">View</button>
            ${record.status === "Saved" ? `<button type="button" data-account="simulate-send" data-key="${record.id}">Simulate Send</button>` : ""}
            ${record.status === "Awaiting Signature" ? `<button type="button" data-account="simulate-sign" data-key="${record.id}">Simulate Signature</button>` : ""}</div>`,
          ]),
          "No SLAs found. Select New SLA to create a sample agreement.",
        )}`;
    }

    setupSignaturePad(canvas) {
      this.signatureDraft = "";
      if (!canvas) return;
      const context = canvas.getContext("2d");
      context.lineWidth = 2.3;
      context.lineCap = "round";
      context.strokeStyle = "#165638";
      const point = (event) => {
        const rect = canvas.getBoundingClientRect();
        return [
          ((event.clientX - rect.left) * canvas.width) / rect.width,
          ((event.clientY - rect.top) * canvas.height) / rect.height,
        ];
      };
      canvas.addEventListener("pointerdown", (event) => {
        canvas.setPointerCapture(event.pointerId);
        context.beginPath();
        context.moveTo(...point(event));
      });
      canvas.addEventListener("pointermove", (event) => {
        if (!canvas.hasPointerCapture(event.pointerId)) return;
        context.lineTo(...point(event));
        context.stroke();
      });
      canvas.addEventListener("pointerup", () => {
        this.signatureDraft = canvas.toDataURL();
        this.shadowRoot.querySelector(
          '[data-account="save-signature"]',
        ).disabled = false;
      });
      if (this.accounts.signature) {
        const image = new Image();
        image.onload = () =>
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
        image.src = this.accounts.signature;
      }
    }

    async setAccountSignature(input) {
      const file = input.files?.[0];
      if (
        !file ||
        !signatureMime.includes(file.type) ||
        file.size > 1024 * 1024
      ) {
        this.signatureDraft = "";
        this.shadowRoot.querySelector(
          '[data-account="save-signature"]',
        ).disabled = true;
        this.shadowRoot.querySelector(".helper").textContent =
          "Choose a sample PNG or JPG up to 1 MB.";
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (!input.isConnected || input.files?.[0] !== file) return;
        this.signatureDraft = reader.result;
        this.shadowRoot.querySelector(
          '[data-account="save-signature"]',
        ).disabled = false;
      };
      reader.readAsDataURL(file);
    }

    invoiceNumber(type) {
      const prefix = type === "Tax Invoice" ? "INV" : "PI";
      return (
        "BIZGEN-" +
        prefix +
        "-" +
        String(this.accounts.nextInvoice).padStart(2, "0")
      );
    }

    invoiceItem() {
      return `<div class="invoice-item">
        <label>Item Name <input class="field" name="item-name" required maxlength="65" placeholder="Item name"></label>
        <label>Description <input class="field" name="item-description" maxlength="120" placeholder="Description (optional)"></label>
        <label>Qty <input class="field" name="item-qty" type="number" min="0.01" max="10000" step=".01" value="1" required></label>
        <label>Price (₹) <input class="field" name="item-price" type="number" min="0" max="10000000" step=".01" value="0" required></label>
        <label>GST % <input class="field" name="item-gst" type="number" min="0" max="100" step=".01" value="18" required></label>
        <label>HSN <input class="field" name="item-hsn" maxlength="10" placeholder="HSN / SAC"></label>
        <button type="button" data-account="remove-item" aria-label="Remove line item">×</button></div>`;
    }

    invoiceValues(form) {
      const data = new FormData(form);
      const items = data.getAll("item-name").map((name, index) => {
        const qty = Number(data.getAll("item-qty")[index]);
        const price = Number(data.getAll("item-price")[index]);
        const gst = Number(data.getAll("item-gst")[index]);
        const base = Math.round(qty * price * 100);
        return {
          name: String(name).trim(),
          qty,
          price,
          gst,
          base,
          tax: Math.round((base * gst) / 100),
          description: String(data.getAll("item-description")[index]),
          hsn: String(data.getAll("item-hsn")[index]),
        };
      });
      const subtotal = items.reduce((sum, item) => sum + item.base, 0);
      const tax = items.reduce((sum, item) => sum + item.tax, 0);
      const central = Math.round(tax / 2);
      return {
        items,
        subtotal,
        central,
        stateTax: tax - central,
        total: subtotal + tax,
      };
    }

    updateInvoiceSummary(form) {
      const preview = form?.querySelector(".invoice-summary");
      if (!preview) return;
      const { subtotal, central, stateTax, total, items } =
        this.invoiceValues(form);
      preview.innerHTML = `<dl>${[
        ["Subtotal", subtotal],
        ["CGST", central],
        ["SGST", stateTax],
        ["Total", total],
      ]
        .map(
          ([label, value]) =>
            `<div><dt>${label}</dt><dd>${billFormat(value)}</dd></div>`,
        )
        .join("")}</dl>
        <p class="meta">${items.length} ${items.length === 1 ? "item" : "items"} · ${form.elements["invoice-type"].value}</p>`;
      const removeButtons = form.querySelectorAll(
        '[data-account="remove-item"]',
      );
      removeButtons.forEach((button) => {
        button.disabled = removeButtons.length === 1;
      });
    }

    openInvoice(dialog) {
      const { company, signature } = this.accounts;
      const code = this.invoiceNumber("Proforma");
      dialog.innerHTML = `<form class="account-form invoice-editor" data-kind="invoice">
        <header class="task-dialog-header"><div><h3 id="account-dialog-title">New Invoice</h3><p class="meta">${escape(company.name)}</p></div>
          <fieldset class="task-type invoice-type"><legend class="screen-reader">Invoice type</legend><div>${[
            "Proforma",
            "Tax Invoice",
          ]
            .map(
              (type, index) =>
                `<label><input type="radio" name="invoice-type" value="${type}" ${index ? "" : "checked"}><span>${type}</span></label>`,
            )
            .join("")}</div></fieldset>
          <button type="button" class="task-dialog-close" data-account="close" aria-label="Close invoice form">×</button></header>
        <div class="invoice-editor-layout">
          <div class="invoice-body">
            <fieldset class="panel invoice-fields"><legend>Invoice Details</legend>
              <label>Invoice Number (Editable) <input class="field" name="invoice-number" maxlength="35" value="${code}" data-auto="${code}" required></label>
              <label>Invoice Date (Issue Date) <input class="field" name="invoice-date" type="date" value="${dateValue(demoDate)}" required></label>
            </fieldset>
            <fieldset class="panel invoice-fields"><legend>Bill To</legend>
              <label class="invoice-wide">Client / Company Name * <input class="field" name="client" maxlength="65" placeholder="e.g. Acme Demo" required></label>
              <label>Email * <input class="field" name="email" type="email" maxlength="95" placeholder="client@example.invalid" required></label>
              <label>Phone <input class="field" name="phone" type="tel" maxlength="25"></label>
              <label>GSTIN <input class="field" name="gstin" maxlength="20"></label>
              <label>Due Date <input class="field" name="due" type="date"></label>
              <label>Customer PAN <input class="field" name="pan" maxlength="12"></label>
              <label class="invoice-wide">Address <input class="field" name="address" maxlength="150"></label>
              <label class="invoice-wide">Payment Link (Razorpay) <input class="field" name="payment-link" type="url" maxlength="200" placeholder="https://example.invalid/pay/..."></label>
            </fieldset>
            <fieldset class="panel invoice-lines"><legend>Line Items</legend><button type="button" data-account="add-item">+ Add Item</button>
              <div class="invoice-item-list">${this.invoiceItem()}</div></fieldset>
            <div class="invoice-fields-bottom"><fieldset class="panel invoice-fields"><legend>Notes</legend><label class="invoice-wide">Notes <textarea class="field" name="notes" rows="3" maxlength="300"></textarea></label></fieldset>
              <fieldset class="panel invoice-fields"><legend>Signature</legend><div class="invoice-wide">${signature ? '<p class="sample">Sample provider mark available</p>' : '<p class="meta">No sample signature saved.</p>'}</div>
                <label class="invoice-wide">Sample signature image (optional) <input type="file" name="invoice-signature" accept="image/png,image/jpeg"></label></fieldset></div>
          </div>
          <aside class="invoice-preview"><h4>Invoice Summary</h4><div class="panel invoice-summary" aria-label="Invoice Summary" aria-live="polite"></div>
            <div class="panel"><h4>From</h4><p>${escape(company.name)}</p><p class="meta">GSTIN: ${escape(company.gstin || "—")}</p></div>
            <div class="panel"><h4>Bank</h4><p class="meta">${escape(company.bank || "—")} · ${escape(company.account || "—")} · ${escape(company.ifsc || "—")}</p></div>
            <p class="meta">Sample only. Create &amp; Send simulates sending in the demo.</p>
            <button type="submit" class="primary" name="invoice-action" value="send">Create &amp; Send</button>
            <button type="submit" name="invoice-action" value="save">Save</button>
            <button type="button" data-account="close">Cancel</button></aside>
        </div></form>`;
      this.updateInvoiceSummary(dialog.querySelector("form"));
      dialog.showModal();
    }

    accountAction(action, key, button) {
      const dialog = this.shadowRoot.querySelector(".account-dialog");
      const { invoices, slas, company, templates } = this.accounts;
      const id = Number(key);
      if (action === "close") {
        dialog.close();
        return;
      }
      if (action === "new-invoice") {
        this.openInvoice(dialog);
        return;
      }
      if (action === "add-item" || action === "remove-item") {
        const form = button.closest("form");
        const rows = form.querySelector(".invoice-item-list");
        if (action === "add-item" && rows.children.length < 20) {
          rows.insertAdjacentHTML("beforeend", this.invoiceItem());
          rows.lastElementChild.querySelector("input").focus();
        } else if (action === "remove-item" && rows.children.length > 1) {
          button.closest(".invoice-item").remove();
        }
        this.updateInvoiceSummary(form);
        return;
      }
      if (action === "invoice-tab") {
        this.accounts.invoiceTab = key;
        this.render();
        return;
      }
      if (action === "consolidated") {
        this.accounts.consolidated = !this.accounts.consolidated;
        this.render();
        return;
      }
      if (
        action === "signature-mode" ||
        action === "clear-signature" ||
        action === "save-signature"
      ) {
        if (action === "signature-mode") this.accounts.signatureMode = key;
        if (action === "clear-signature") this.accounts.signature = "";
        if (action === "save-signature" && this.signatureDraft)
          this.accounts.signature = this.signatureDraft;
        this.render(
          action === "save-signature" ? "Sample provider mark saved." : "",
        );
        return;
      }
      if (action === "download-template") {
        const file = templates[id];
        if (!file) return;
        const href = URL.createObjectURL(file);
        const link = document.createElement("a");
        link.href = href;
        link.download = file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(href), 1000);
        return;
      }
      const invoice = invoices.find((item) => item.id === id);
      const sla = slas.find((item) => item.id === id);
      if (action === "simulate-send" || action === "simulate-sign") {
        const from =
          action === "simulate-send" ? "Saved" : "Awaiting Signature";
        if (sla?.status === from) {
          sla.status =
            action === "simulate-send" ? "Awaiting Signature" : "Fully Signed";
          this.render("Sample SLA status updated to " + sla.status + ".");
        }
        return;
      }
      if (
        (action === "invoice-detail" && invoice) ||
        (action === "sla-detail" && sla)
      ) {
        const title = action === "invoice-detail" ? invoice.number : sla.number;
        const body =
          action === "invoice-detail"
            ? `<p>${escape(invoice.client)} · ${invoice.type}</p>
          ${this.hrTable(
            ["Item", "Qty", "Price", "GST %"],
            invoice.items.map((item) => [
              escape(item.name),
              item.qty,
              billFormat(Math.round(item.price * 100)),
              item.gst,
            ]),
            "",
          )}
          <p>Total: ${billFormat(invoice.total)} · Received: ${billFormat(invoice.paid)} · Outstanding: ${billFormat(invoice.total - invoice.paid)}</p>
          ${invoice.signatureName ? `<p class="meta">Sample signature: ${escape(invoice.signatureName)}</p>` : ""}`
            : `<p>${escape(sla.client)} · ${escape(sla.title)}</p><p>Contract value: ${billFormat(sla.value)}</p><p>Status: ${sla.status}</p>
          ${sla.template ? `<p class="meta">Sample template: ${escape(sla.template)}</p>` : ""}`;
        dialog.innerHTML = `<h3 id="account-dialog-title">${escape(title)}</h3>${body}<div class="actions"><button type="button" data-account="close">Close</button></div>`;
        dialog.showModal();
        return;
      }
      let title;
      let fields;
      if (action === "company") {
        title = "My Company";
        fields = [
          ["name", "Company Name"],
          ["gstin", "GSTIN"],
          ["bank", "Bank"],
          ["account", "Sample Account Number"],
          ["ifsc", "IFSC"],
        ]
          .map(
            ([field, label]) =>
              `<label>${label} <input class="field" name="${field}" maxlength="75" value="${escape(company[field])}" ${field === "name" ? "required" : ""}></label>`,
          )
          .join("");
      } else if (action === "new-sla") {
        title = "New SLA";
        fields = `<label>Client <input class="field" name="client" maxlength="65" required></label>
          <label>Agreement Title <input class="field" name="title" maxlength="85" required></label>
          <label>Contract Value (₹) <input class="field" name="value" type="number" min="0" max="10000000" step=".01" value="0" required></label>
          <label>SLA Template <select class="field" name="template">${option("No template", "")}${templates.map((file, index) => option(escape(file.name), index)).join("")}</select></label>
          <p class="meta">This creates a sample SLA draft.</p>`;
      } else if (action === "template") {
        title = "Upload SLA Template";
        fields =
          '<label>Sample Word template <input class="field" name="template-file" type="file" accept=".docx" required></label><p class="meta">Use a sample .docx up to 2 MB. The template stays in this demo session.</p>';
      } else if (action === "payment" && invoice) {
        title = "Record Sample Payment";
        fields = `<p class="meta">${escape(invoice.number)} · Outstanding ${billFormat(invoice.total - invoice.paid)}</p>
          <label>Sample amount received (₹) <input class="field" type="number" name="payment-amount" min=".01" max="${(invoice.total - invoice.paid) / 100}" step=".01" required></label>`;
      } else return;
      dialog.innerHTML = `<form class="account-form" data-kind="${action}" data-id="${id || 0}"><h3 id="account-dialog-title">${title}</h3>${fields}
        <div class="actions"><button type="button" data-account="close">Cancel</button><button type="submit" class="primary">Save</button></div></form>`;
      dialog.showModal();
    }

    saveAccounts(event) {
      event.preventDefault();
      const form = event.target;
      const values = new FormData(form);
      const { kind, id } = form.dataset;
      const get = (name) => String(values.get(name) ?? "").trim();
      const { invoices, slas, templates } = this.accounts;
      const dialog = this.shadowRoot.querySelector(".account-dialog");
      let message;
      if (kind === "invoice") {
        const number = get("invoice-number");
        const field = form.elements["invoice-number"];
        if (
          !number ||
          invoices.some(
            (row) => row.number.toLowerCase() === number.toLowerCase(),
          )
        ) {
          field.setCustomValidity(
            number
              ? "Invoice number already exists."
              : "Enter an invoice number.",
          );
          field.reportValidity();
          return;
        }
        const signature = values.get("invoice-signature");
        if (
          signature?.size &&
          (!signatureMime.includes(signature.type) ||
            signature.size > 1024 * 1024)
        ) {
          form.elements["invoice-signature"].setCustomValidity(
            "Choose a sample PNG or JPG up to 1 MB.",
          );
          form.elements["invoice-signature"].reportValidity();
          return;
        }
        const client = get("client");
        if (!client) {
          form.elements.client.focus();
          return;
        }
        const sending = event.submitter?.value === "send";
        invoices.push({
          id: this.accounts.nextInvoice++,
          number,
          client,
          type: get("invoice-type"),
          date: get("invoice-date"),
          due: get("due"),
          email: get("email"),
          phone: get("phone"),
          gstin: get("gstin"),
          pan: get("pan"),
          address: get("address"),
          paymentLink: get("payment-link"),
          notes: get("notes"),
          signatureName: signature?.name ?? "",
          ...this.invoiceValues(form),
          status: sending ? "Sent (Demo)" : "Saved",
          paid: 0,
        });
        this.accounts.invoiceTab = "All Invoices";
        this.accounts.consolidated = false;
        message = sending
          ? "Sample invoice saved and send simulated."
          : "Sample invoice saved.";
      } else if (kind === "company") {
        if (!get("name")) {
          form.elements.name.focus();
          return;
        }
        for (const key of Object.keys(this.accounts.company))
          this.accounts.company[key] = get(key);
        message = "Sample company details saved.";
      } else if (kind === "new-sla") {
        if (!get("client") || !get("title")) {
          form.elements[!get("client") ? "client" : "title"].focus();
          return;
        }
        const id = this.accounts.nextSla++;
        const template = get("template");
        slas.push({
          id,
          number: "SLA-" + String(id).padStart(2, "0"),
          client: get("client"),
          title: get("title"),
          value: Math.round(Number(get("value")) * 100),
          status: "Saved",
          template:
            template === "" ? "" : (templates[Number(template)]?.name ?? ""),
        });
        this.accounts.search = "";
        message = "Sample SLA saved.";
      } else if (kind === "template") {
        const file = values.get("template-file");
        if (
          !file?.size ||
          !/\.docx$/i.test(file.name) ||
          file.size > 2 * 1024 * 1024
        ) {
          form.elements["template-file"].setCustomValidity(
            "Choose a sample .docx up to 2 MB.",
          );
          form.elements["template-file"].reportValidity();
          return;
        }
        templates.push(file);
        message = "Sample template added.";
      } else if (kind === "payment") {
        const invoice = invoices.find((row) => row.id === Number(id));
        const amount = Math.round(100 * Number(get("payment-amount")));
        if (!invoice || amount <= 0 || amount > invoice.total - invoice.paid)
          return;
        invoice.paid += amount;
        message = "Sample payment recorded.";
      } else return;
      dialog.close();
      this.render(message);
    }

    renderAnalytics(content) {
      const { month, department, search, tab, period, from, to } =
        this.analytics;
      if (this.view === "leaderboard") {
        const groups = [
          ["all", "Overall"],
          ...this.hr.departments.map(({ id, name }) => [id, name]),
          ["0", "Unassigned"],
        ];
        content.innerHTML = `
          <div class="analytics-toolbar">
            <div class="period" aria-label="Leaderboard view">${groups.map(([id, label]) => `<button type="button" data-analytics="department" data-key="${id}" aria-pressed="${department === String(id)}">${escape(label)}</button>`).join("")}</div>
            <div class="analytics-month" aria-label="Leaderboard month">
              <button type="button" data-analytics="month" data-key="1" aria-label="Previous month">‹</button>
              <strong>${longMonth.format(firstOfMonth(month))}</strong>
              <button type="button" data-analytics="month" data-key="-1" aria-label="Next month" ${month === 0 ? "disabled" : ""}>›</button>
            </div>
          </div>
          <div class="analytics-podium"></div>
          <section class="panel analytics-rankings" aria-label="Employee Rankings">
            <div class="panel-head"><div><h3>Employee Rankings</h3><p class="meta">Points use the sample scoring rules in Settings.</p></div>
              <input class="field filter" name="ranking-search" type="search" aria-label="Search employees" placeholder="Search employees..."></div>
            <div class="ranking-results"></div>
          </section>`;
        content.querySelector("[name=ranking-search]").value = search;
        this.renderRankings();
      } else {
        content.innerHTML = `
          <div class="analytics-toolbar reports-toolbar">
            <div class="period" aria-label="Report period">${Object.entries(
              reportPeriods,
            )
              .map(
                ([value, label]) => `
              <button type="button" data-analytics="period" data-key="${value}" aria-pressed="${period === value}">${label}</button>`,
              )
              .join("")}</div>
            ${
              period === "custom"
                ? `<div class="custom-dates"><label>Start Date <input type="date" data-analytics-date="from" value="${from}"></label>
              <label>End Date <input type="date" data-analytics-date="to" value="${to}"></label></div>`
                : ""
            }
            <button type="button" data-analytics="export">Export</button>
          </div>
          <div class="report-tabs" aria-label="Reports categories">${Object.entries(
            reportTabs,
          )
            .map(
              ([value, label]) => `
            <button type="button" data-analytics="tab" data-key="${value}" aria-pressed="${value === tab}">${label}</button>`,
            )
            .join("")}</div>
          <div class="report-results"></div>`;
        this.renderReportResults();
      }
    }

    analyticsData(from, to) {
      const within = (date) => date >= from && date <= to;
      const dates = ["2026-11-23", "2026-11-24", "2026-11-25"].filter(
        (day) =>
          within(day) &&
          !this.hr.holidays.some((holiday) => holiday.date === day),
      );
      const leads = this.leads.filter((lead) =>
        within(dateValue(dateFor(lead.age))),
      );
      const callRecords = calls.filter((call) =>
        within(dateValue(dateFor(call.age))),
      );
      const employees = this.hr.employees.filter(
        ({ role }) => role !== "Super Admin",
      );
      const ranked = employees
        .map((person, index) => {
          const assigned = leads.filter(
            ({ id }) => (id - 1) % team.length === index,
          );
          const answered = callRecords.filter((call) => call.minutes > 0);
          const days = dates.filter(
            (day) =>
              !this.hr.leaves.some(
                (leave) =>
                  leave.employee === person.id &&
                  leave.date === day &&
                  leave.status === "Approved",
              ) &&
              (day === "2026-11-23" || (day === "2026-11-24" && person.id % 2)),
          ).length;
          const sprints = this.work.sprints.filter(
            (sprint) =>
              sprint.state === "Completed" &&
              within(sprint.end) &&
              sprint.team.some(
                (memberIndex) => team[memberIndex]?.name === person.name,
              ),
          ).length;
          const won = assigned.filter((lead) => lead.stage === 3).length;
          const earned = assigned.reduce((sum, lead) => sum + revenue(lead), 0);
          const talk = answered
            .filter(({ age }) => age % team.length === index)
            .reduce((sum, call) => sum + call.minutes, 0);
          const rules = this.admin.scoring;
          return {
            person,
            days,
            sprints,
            won,
            leads: assigned.length,
            contacted: assigned.filter((lead) => lead.stage > 0).length,
            revenue: earned,
            calls: callRecords.filter(({ age }) => age % team.length === index)
              .length,
            talk,
            score: Math.round(
              days * rules.present +
                (rules.sprintEnabled ? sprints * rules.sprint : 0) +
                (rules.callsEnabled
                  ? won * rules.conversion +
                    (earned / 1000) * rules.revenue +
                    (talk / 60) * rules.talk
                  : 0),
            ),
          };
        })
        .sort(
          (a, b) =>
            b.score - a.score || a.person.name.localeCompare(b.person.name),
        );
      return { leads, callRecords, ranked };
    }

    renderRankings() {
      const { month, department, search } = this.analytics;
      const first = firstOfMonth(month);
      const last = month
        ? new Date(firstOfMonth(month - 1).getTime() - dayMs)
        : demoDate;
      const ranked = this.analyticsData(
        dateValue(first),
        dateValue(last),
      ).ranked.filter(
        ({ person }) =>
          this.admin.scoring.roles.includes(person.role) &&
          (department === "all" || person.department === Number(department)),
      );
      const numbered = ranked.map((row, index) => ({
        ...row,
        rank: index + 1,
      }));
      const root = this.shadowRoot;
      root.querySelector(".analytics-podium").innerHTML = [2, 1, 3]
        .map((rank) => {
          const row = numbered[rank - 1];
          if (!row) return "";
          return `<article class="panel podium-card" data-rank="${rank}">
          <div class="podium-icon" aria-hidden="true">${icon("users")}<b>${rank}</b></div>
          <strong>${escape(row.person.name)}</strong><small>${rank === 1 ? "Champion" : rank === 2 ? "Team Member" : "Star Player"}</small>
          <p><b>${row.score}</b> PTS</p></article>`;
        })
        .join("");
      const matches = numbered.filter(({ person }) =>
        person.name.toLowerCase().includes(search.trim().toLowerCase()),
      );
      root.querySelector(".ranking-results").innerHTML = this.hrTable(
        ["Rank", "Member", "Stats", "Score Breakdown", "Total Pts"],
        matches.map((row) => [
          "#" + row.rank,
          `<strong>${escape(row.person.name)}</strong><p class="meta">Employee · ${row.person.department ? escape(this.hrDepartment(row.person.department)) : "Unassigned"}</p>`,
          `${row.days} days · ${row.sprints} sprints`,
          `${row.days} A · ${row.sprints * 3} S · ${row.won * 5} C`,
          `<strong>${row.score}</strong>`,
        ]),
        "No employees match this search.",
      );
    }

    analyticsBounds() {
      const { period, from, to } = this.analytics;
      const today = dateValue(demoDate);
      if (period === "custom") return [from, to];
      return [
        period === "today"
          ? today
          : period === "year"
            ? today.slice(0, 4) + "-01-01"
            : dateValue(firstOfMonth()),
        today,
      ];
    }

    reportModel() {
      const [from, to] = this.analyticsBounds();
      const { leads, ranked, callRecords } = this.analyticsData(from, to);
      const { tab } = this.analytics;
      const won = leads.filter((lead) => lead.stage === 3).length;
      const answered = callRecords.filter((call) => call.minutes > 0).length;
      const talk = callRecords.reduce((sum, call) => sum + call.minutes, 0);
      const percent = (value, total) =>
        (total ? ((100 * value) / total).toFixed(1).replace(/\.0$/, "") : "0") +
        "%";
      const stats = [
        ["Conversion Rate", percent(won, leads.length), "green"],
        [
          "Deals Won & Revenue",
          `${won} · ${inr.format(leads.reduce((sum, lead) => sum + revenue(lead), 0))}`,
          "blue",
        ],
        ["Total Calls Made", callRecords.length, "blue"],
        ["Call Answer Rate", percent(answered, callRecords.length)],
      ];
      let title = "Per-Employee Sales & C2C Performance";
      let headers = [
        "#",
        "Employee",
        "Total Leads",
        "Contacted",
        "Yet-to-Talk",
        "Won",
        "Win Rate",
        "Calls",
        "Talk (min)",
      ];
      let rows = ranked
        .filter((row) => row.leads || row.calls)
        .map((row, index) => [
          index + 1,
          row.person.name,
          row.leads,
          row.contacted,
          row.leads - row.contacted,
          row.won,
          percent(row.won, row.leads),
          row.calls,
          row.talk,
        ]);
      if (tab === "leads") {
        title = "Lead Source Performance";
        headers = ["Source", "Total Leads", "Contacted", "Won", "Win Rate"];
        rows = [...new Set(leads.map((lead) => lead.source))].map((source) => {
          const own = leads.filter((lead) => lead.source === source);
          const conversions = own.filter((lead) => lead.stage === 3).length;
          return [
            source,
            own.length,
            own.filter((lead) => lead.stage > 0).length,
            conversions,
            percent(conversions, own.length),
          ];
        });
      } else if (tab === "departments") {
        title = "Department Performance";
        headers = [
          "Department",
          "Employees",
          "Total Leads",
          "Deals Won",
          "Revenue",
        ];
        rows = [...this.hr.departments, { id: 0, name: "Unassigned" }].map(
          ({ id, name }) => {
            const group = ranked.filter(
              ({ person }) => person.department === id,
            );
            const sum = (key) =>
              group.reduce((total, row) => total + row[key], 0);
            return [
              name,
              group.length,
              sum("leads"),
              sum("won"),
              inr.format(sum("revenue")),
            ];
          },
        );
        stats.splice(
          0,
          stats.length,
          ["Departments", this.hr.departments.length],
          ["Employees", ranked.length],
          [
            "Assigned Employees",
            ranked.filter(({ person }) => person.department).length,
          ],
          ["Deals Won", won],
        );
      } else if (tab === "voice") {
        title = "Sample Call Activity";
        headers = ["Date", "Call Outcome", "Talk (min)", "Interested"];
        rows = callRecords.map(({ age, minutes, interested }) => [
          dateValue(dateFor(age)),
          minutes ? "Answered" : "No answer",
          minutes,
          interested ? "Yes" : "No",
        ]);
        stats.splice(
          0,
          stats.length,
          ["Total Calls Made", callRecords.length],
          ["Answered Calls", answered],
          ["Call Answer Rate", percent(answered, callRecords.length)],
          ["Talk Time", talk + " min"],
        );
      } else if (tab === "employees") {
        title = "Employee Report";
        headers = [
          "Employee",
          "Department",
          "Days Present",
          "Completed Sprints",
          "Deals Won",
        ];
        rows = ranked.map(({ person, days, sprints, won }) => [
          person.name,
          this.hrDepartment(person.department),
          days,
          sprints,
          won,
        ]);
        stats.splice(
          0,
          stats.length,
          ["Employees", ranked.length],
          ["Days Present", ranked.reduce((sum, row) => sum + row.days, 0)],
          [
            "Completed Sprints",
            this.work.sprints.filter(
              (sprint) =>
                sprint.state === "Completed" &&
                sprint.end >= from &&
                sprint.end <= to,
            ).length,
          ],
          ["Deals Won", won],
        );
      } else if (tab === "security") {
        title = "Sample Login Access";
        headers = ["Employee", "Department", "Role", "Login Access"];
        rows = ranked.map(({ person }) => [
          person.name,
          this.hrDepartment(person.department),
          person.role,
          person.active ? "Active" : "Inactive",
        ]);
        stats.splice(
          0,
          stats.length,
          ["Team Members", ranked.length],
          [
            "Active Access",
            ranked.filter(({ person }) => person.active).length,
          ],
          [
            "Inactive Access",
            ranked.filter(({ person }) => !person.active).length,
          ],
        );
      }
      return {
        from,
        to,
        leads,
        callRecords,
        stats,
        title,
        headers,
        rows,
        won,
        tab,
      };
    }

    reportTrend(leads, callRecords, from, to) {
      const start = new Date(from).getTime();
      const end = new Date(to).getTime();
      const interval = Math.max(1, Math.ceil(((end - start) / dayMs + 1) / 26));
      const bins = [];
      for (let day = start; day <= end; day += interval * dayMs) {
        const cutoff = day + interval * dayMs;
        const matching = leads.filter((lead) => {
          const date = dateFor(lead.age).getTime();
          return date >= day && date < cutoff;
        });
        bins.push([
          matching.length,
          matching.filter((lead) => lead.stage === 3).length,
          callRecords.filter((call) => {
            const date = dateFor(call.age).getTime();
            return date >= day && date < cutoff;
          }).length,
          shortDate.format(new Date(day)),
        ]);
      }
      const max = Math.max(1, ...bins.flatMap((bin) => bin.slice(0, 3)));
      const palette = ["#0595bb", "#14895d", "#7750c6"];
      return `<section class="panel analytics-section"><h3>Lead Conversion &amp; Call Activity Trend</h3><p class="meta">Sample leads, conversions and calls</p>
        <svg class="report-trend" viewBox="0 0 700 170" role="img" aria-label="Trend by date: ${leads.length} leads, ${leads.filter((lead) => lead.stage === 3).length} conversions, ${callRecords.length} calls">
          ${[0, 1, 2, 3, 4].map((i) => `<line x1="24" x2="678" y1="${18 + i * 32}" y2="${18 + i * 32}"/>`).join("")}
          ${palette.map((color, index) => `<polyline fill="none" stroke="${color}" stroke-width="3" points="${bins.map((bin, i) => `${24 + (654 * i) / Math.max(1, bins.length - 1)},${146 - (128 * bin[index]) / max}`).join(" ")}"/>`).join("")}
          ${bins
            .map((bin, i) =>
              i !== 0 && i !== bins.length - 1 && i % 5
                ? ""
                : `<text x="${24 + (654 * i) / Math.max(1, bins.length - 1)}" y="166" text-anchor="middle">${bin[3]}</text>`,
            )
            .join("")}
        </svg><p class="report-key"><span>Leads</span><span>Converted</span><span>Calls</span></p></section>`;
    }

    renderReportResults() {
      const model = this.reportModel();
      const {
        tab,
        stats,
        title,
        headers,
        rows,
        leads,
        from,
        to,
        won,
        callRecords,
      } = model;
      const bands = [
        ["Hot Intent", leads.filter((lead) => lead.stage >= 2).length],
        ["Warm Nurture", leads.filter((lead) => lead.stage === 1).length],
        ["Cold Interest", leads.filter((lead) => lead.stage === 0).length],
      ];
      const journey = [
        ["New Captured", leads.length],
        ["Yet to Talk", bands[2][1]],
        ["Contacted", leads.length - bands[2][1]],
        ["Qualified (Hot/Warm)", bands[0][1] + bands[1][1]],
        ["Deals Won", won],
      ];
      const graph = (pairs, max) =>
        pairs
          .map(
            ([name, count]) => `
        <div class="report-bar"><span>${name}</span><strong>${count}</strong><meter min="0" max="${Math.max(1, max)}" value="${count}"></meter></div>`,
          )
          .join("");
      this.shadowRoot.querySelector(".report-results").innerHTML = `
        <p class="meta analytics-range">${shortDate.format(new Date(from))} – ${workDate.format(new Date(to))} · Sample report</p>
        ${this.hrStats(stats)}
        ${
          tab === "sales" || tab === "leads"
            ? `
          <div class="analytics-pair">
            <section class="panel analytics-section"><h3>Lead Quality Categorization</h3><p class="meta">Sample intent derived from lead stage</p>
              <div class="report-bands">${bands.map(([name, count], index) => `<div data-band="${index}"><span>${name}</span><b>${count}</b></div>`).join("")}</div></section>
            <section class="panel analytics-section"><h3>AI Lead Score Bands</h3><p class="meta">Illustrative bands derived from lead stage</p>
              ${graph(
                [
                  ["High Score (70+)", bands[0][1]],
                  ["Medium Score (40–69)", bands[1][1]],
                  ["Low Score (<40)", bands[2][1]],
                ],
                leads.length,
              )}</section>
          </div>
          <section class="panel analytics-section"><h3>Sales Lead Journey</h3><div class="report-journey">${graph(journey, leads.length)}</div></section>`
            : ""
        }
        ${tab === "sales" || tab === "voice" ? this.reportTrend(leads, callRecords, from, to) : ""}
        <section class="panel analytics-section" aria-label="${title}"><h3>${title}</h3>
          ${this.hrTable(
            headers,
            rows.map((row) => row.map((cell) => escape(String(cell)))),
            "No sample data for the selected period.",
          )}</section>`;
    }

    downloadCsv(filename, headers, rows) {
      const cell = (value) =>
        '"' +
        String(value)
          .replace(/^[\s\x00-\x1f]*[=+@-]/, "'$&")
          .replace(/"/g, '""') +
        '"';
      const blob = new Blob(
        [[headers, ...rows].map((row) => row.map(cell).join(",")).join("\r\n")],
        { type: "text/csv" },
      );
      const href = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = href;
      link.download = filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    }

    analyticsAction(action, key) {
      if (action === "export") {
        const { headers, rows } = this.reportModel();
        this.downloadCsv(
          "sample-" + this.analytics.tab + "-report.csv",
          headers,
          rows,
        );
        return;
      }
      if (action === "month")
        this.analytics.month = Math.max(
          0,
          Math.min(11, this.analytics.month + Number(key)),
        );
      else if (["department", "period", "tab"].includes(action))
        this.analytics[action] = key;
      else return;
      this.render();
      [...this.shadowRoot.querySelectorAll("[data-analytics]")]
        .find(
          (button) =>
            button.dataset.analytics === action &&
            button.dataset.key === key &&
            !button.disabled,
        )
        ?.focus();
    }

    hrDepartment(id) {
      return (
        this.hr.departments.find((item) => item.id === id)?.name ??
        "No Department"
      );
    }

    hrTable(headers, rows, empty) {
      return rows.length
        ? `<div class="hr-scroll"><table><thead><tr>${headers.map((heading) => `<th scope="col">${heading}</th>`).join("")}</tr></thead>
        <tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`
        : `<p class="hr-empty">${empty}</p>`;
    }

    hrStats(stats) {
      return `<div class="hr-stats">${stats
        .map(
          ([label, value, color]) => `
        <article class="panel" data-tone="${color ?? "green"}"><strong>${value}</strong><span>${label}</span></article>`,
        )
        .join("")}</div>`;
    }

    hrEmployeeOptions(includeAdmin = false) {
      const employees = this.hr.employees.filter(
        (employee) => includeAdmin || employee.role !== "Super Admin",
      );
      return (
        option("All Employees (" + employees.length + ")", "all") +
        employees
          .map((employee) => option(escape(employee.name), employee.id))
          .join("")
      );
    }

    renderHr(content) {
      const search = (label) =>
        `<input class="field filter" name="hr-search" type="search" aria-label="${label}" placeholder="${label}...">`;
      const select = (label, key, options) =>
        `<select class="field" aria-label="${label}" data-hr-filter="${key}">${options}</select>`;
      const { period, from, to, monitoringDate } = this.hr;
      let toolbar;
      if (this.view === "hrTeam") {
        toolbar = `${search("Search team members")} <button class="primary" type="button" data-hr="employee">+ Add User</button>`;
      } else if (this.view === "hrDepartments") {
        toolbar = `${search("Search departments")} <button type="button" data-hr="columns">Workspace Default Columns</button>
          <button type="button" class="primary" data-hr="department">+ Add Department</button>`;
      } else if (this.view === "hrAttendance") {
        toolbar = `${search("Search employees")} ${select("Attendance employee", "employee", this.hrEmployeeOptions())}
          <div class="period">${["Today", "This Month", "Year", "Custom"]
            .map(
              (range) =>
                `<button type="button" data-hr="period" data-key="${range}" aria-pressed="${period === range}">${range}</button>`,
            )
            .join("")}</div>
          ${
            period === "Custom"
              ? `<label>From <input class="field" type="date" data-hr-filter="from" value="${from}" aria-label="Attendance start date"></label>
            <label>To <input class="field" type="date" data-hr-filter="to" value="${to}" aria-label="Attendance end date"></label>`
              : ""
          }
          <button type="button" data-hr="export">Export</button>`;
      } else if (this.view === "hrLeave") {
        toolbar = select(
          "Leave logs",
          "leaveFilter",
          ["All Logs", "Pending", "Approved", "Rejected"]
            .map((status) => option(status, status))
            .join(""),
        );
      } else {
        toolbar = `${search("Search employees")} ${select("Monitoring employee", "employee", this.hrEmployeeOptions(true))}
          ${select("Monitoring team", "monitoringDepartment", option("All Team", "all") + this.hr.departments.map((item) => option(escape(item.name), item.id)).join(""))}
          <input class="field" type="date" aria-label="Monitoring date" data-hr-filter="monitoringDate" value="${monitoringDate}">
          <button type="button" data-hr="refresh">Refresh</button>`;
      }
      content.innerHTML = `<div class="hr-toolbar">${toolbar}</div><div class="hr-results"></div>`;
      const searchField = content.querySelector("[name=hr-search]");
      if (searchField) searchField.value = this.hr.query[this.view] ?? "";
      content.querySelectorAll("select[data-hr-filter]").forEach((field) => {
        const key = field.dataset.hrFilter;
        field.value =
          key === "employee"
            ? (this.hr.employee[this.view] ?? "all")
            : this.hr[key];
      });
      this.renderHrResults();
    }

    hrAttendance() {
      const { period, from, to, holidays, employee, query } = this.hr;
      const dates = ["2026-11-23", "2026-11-24", "2026-11-25"];
      const working = dates.filter(
        (day) =>
          !holidays.some((holiday) => holiday.date === day) &&
          (period === "Today"
            ? day === "2026-11-25"
            : period === "Custom"
              ? day >= from && day <= to
              : true),
      );
      const selected = employee.hrAttendance ?? "all";
      const term = (query.hrAttendance ?? "").trim().toLowerCase();
      const rows = this.hr.employees
        .filter(
          (person) =>
            person.role !== "Super Admin" &&
            (selected === "all" || Number(selected) === person.id) &&
            person.name.toLowerCase().includes(term),
        )
        .map((person) => ({
          person,
          logs: working.map((day) => ({
            day,
            status: this.hr.leaves.some(
              (leave) =>
                leave.employee === person.id &&
                leave.date === day &&
                leave.status === "Approved",
            )
              ? "Leave"
              : day === "2026-11-23" || (day === "2026-11-24" && person.id % 2)
                ? "Present"
                : "Absent",
          })),
        }));
      return { working, rows };
    }

    renderHrResults() {
      const target = this.shadowRoot.querySelector(".hr-results");
      const {
        employees,
        departments,
        leaves,
        holidays,
        teamDepartment,
        holidayYear,
        leaveFilter,
        monitorTab,
        employee,
        monitoringDate,
        monitoringDepartment,
      } = this.hr;
      const term = (this.hr.query[this.view] ?? "").trim().toLowerCase();
      if (this.view === "hrTeam") {
        const tabs = [
          ["all", "All Members"],
          ...departments.map(({ id, name }) => [String(id), name]),
          ["0", "No Department"],
        ];
        const list = employees.filter(
          (person) =>
            (teamDepartment === "all" ||
              Number(teamDepartment) === person.department) &&
            [person.name, person.email ?? ""]
              .join(" ")
              .toLowerCase()
              .includes(term),
        );
        target.innerHTML = `<div class="period hr-tabs">${tabs
          .map(
            ([id, name]) => `
          <button type="button" data-hr="team-filter" data-key="${id}" aria-pressed="${teamDepartment === id}">${escape(name)} · ${employees.filter((person) => id === "all" || Number(id) === person.department).length}</button>`,
          )
          .join("")}</div>
          <section class="panel" aria-label="Team Management table">${this.hrTable(
            [
              "User",
              "Role Status",
              "Department",
              "Joined",
              "Login Access",
              "Actions",
            ],
            list.map((person) => [
              `<strong>${escape(person.name)}</strong><p class="meta">${escape(person.email ?? "user" + person.id + "@example.invalid")}</p>`,
              person.role,
              escape(this.hrDepartment(person.department)),
              person.joined ?? "21 Oct 2026",
              `<span class="hr-badge" data-state="${person.active ? "Active" : "Inactive"}">${person.active ? "Active" : "Inactive"}</span>`,
              `<div class="hr-actions"><button type="button" data-hr="employee" data-key="${person.id}" aria-label="Edit ${escape(person.name)}">Edit</button>
                ${person.role !== "Super Admin" ? `<button type="button" data-hr="access" data-key="${person.id}" aria-label="${person.active ? "Disable" : "Enable"} demo access for ${escape(person.name)}">${person.active ? "Disable" : "Enable"}</button>` : ""}</div>`,
            ]),
            "No team members found.",
          )}</section>`;
      } else if (this.view === "hrDepartments") {
        const rows = departments.filter((item) =>
          item.name.toLowerCase().includes(term),
        );
        target.innerHTML =
          rows
            .map(
              (item) => `<article class="panel row hr-dept">
          <div><h3>${escape(item.name)}</h3><p class="meta">${employees.filter((person) => person.department === item.id).length} employees</p></div>
          <div class="hr-actions"><button type="button" data-hr="columns" data-key="${item.id}" aria-label="Columns for ${escape(item.name)}">Columns</button>
          <button type="button" data-hr="department" data-key="${item.id}" aria-label="Edit ${escape(item.name)}">Edit</button></div></article>`,
            )
            .join("") || '<p class="hr-empty">No departments found.</p>';
      } else if (this.view === "hrAttendance") {
        const { working, rows } = this.hrAttendance();
        const count = (status) =>
          rows.reduce(
            (sum, row) =>
              sum + row.logs.filter((log) => log.status === status).length,
            0,
          );
        target.innerHTML = `${this.hrStats([
          ["Working Days", working.length],
          ["Present", count("Present")],
          ["Absent / Leave", count("Absent") + count("Leave"), "red"],
          ["Required / Day", "8 hrs", "purple"],
          ["Total Employees", rows.length, "blue"],
        ])}
          <section class="panel hr-panel" aria-label="Employee Summary"><h3>Employee Summary</h3><p class="meta">Review attendance logs for the sample dates.</p>
            ${this.hrTable(
              [
                "Employee",
                "Present",
                "WFH",
                "Leave",
                "Half Day",
                "Holidays",
                "Absent",
                "Idle",
                "Monitored",
                "Unmonitored",
                "Short Days",
              ],
              rows.map(({ person, logs }) => [
                `<button type="button" data-hr="attendance-log" data-key="${person.id}">${escape(person.name)}</button>`,
                logs.filter((log) => log.status === "Present").length || "—",
                "—",
                logs.filter((log) => log.status === "Leave").length || "—",
                "—",
                "—",
                logs.filter((log) => log.status === "Absent").length || "—",
                "—",
                "—",
                "—",
                0,
              ]),
              "No employee results.",
            )}</section>
          <section class="panel hr-panel" aria-label="Holidays"><div class="panel-head"><div><h3>Holidays</h3><p class="meta">Declared non-working days are excluded from sample attendance.</p></div>
            <div class="hr-actions"><select class="field" aria-label="Holiday year" data-hr-filter="holidayYear">${[
              ...new Set([
                2026,
                2027,
                ...holidays.map(({ date }) => Number(date.slice(0, 4))),
              ]),
            ]
              .sort()
              .map(
                (year) =>
                  `<option ${year === holidayYear ? "selected" : ""}>${year}</option>`,
              )
              .join("")}</select>
              <button type="button" data-hr="holiday" class="primary">+ Add Holiday</button></div></div>
            ${this.hrTable(
              ["Date", "Holiday"],
              holidays
                .filter(({ date }) => date.startsWith(String(holidayYear)))
                .map(({ date, title }) => [date, escape(title)]),
              "No holidays declared for " + holidayYear + ".",
            )}</section>`;
      } else if (this.view === "hrLeave") {
        const count = (status) =>
          leaves.filter((leave) => leave.status === status).length;
        target.innerHTML = `${this.hrStats([
          ["Total Applied", leaves.length],
          ["Approved", count("Approved")],
          ["Pending", count("Pending"), "amber"],
          ["Rejected", count("Rejected"), "red"],
          [
            "Days Taken",
            leaves.filter(
              (leave) =>
                leave.status === "Approved" &&
                leave.date <= dateValue(demoDate),
            ).length,
            "blue",
          ],
        ])}
          <section class="panel hr-panel" aria-label="All Leave Requests"><h3>All Leave Requests</h3>
            ${this.hrTable(
              ["Employee", "Type", "Date", "Status", "Actions"],
              leaves
                .filter(
                  (leave) =>
                    leaveFilter === "All Logs" || leave.status === leaveFilter,
                )
                .map((leave) => [
                  escape(
                    employees.find((person) => person.id === leave.employee)
                      .name,
                  ),
                  leave.type,
                  leave.date,
                  leave.status,
                  leave.status === "Pending"
                    ? `<div class="hr-actions"><button type="button" data-hr="approve" data-key="${leave.id}">Approve</button><button type="button" data-hr="reject" data-key="${leave.id}">Reject</button></div>`
                    : "—",
                ]),
              "No leave requests found.",
            )}</section>`;
      } else {
        const list = employees.filter(
          (person) =>
            person.role !== "Super Admin" &&
            person.name.toLowerCase().includes(term) &&
            ((employee.hrMonitoring ?? "all") === "all" ||
              person.id === Number(employee.hrMonitoring)) &&
            (monitoringDepartment === "all" ||
              person.department === Number(monitoringDepartment)),
        );
        const current = monitoringDate === dateValue(demoDate);
        target.innerHTML = `${this.hrStats([
          ["Total Team", employees.length],
          ["Present Today", 0],
          [
            "Logged In",
            current ? list.filter((person) => person.active).length : 0,
            "blue",
          ],
          ["Absent Today", 0, "red"],
          ["On Leave", 0, "amber"],
          ["Break / Offline", 0, "purple"],
          ["Access Needed", current ? list.length : 0, "amber"],
        ])}
          <div class="period hr-tabs">${["Live View", "Meeting Recordings"].map((label) => `<button type="button" data-hr="monitor-tab" data-key="${label}" aria-pressed="${label === monitorTab}">${label}</button>`).join("")}</div>
          ${
            monitorTab === "Meeting Recordings"
              ? '<p class="hr-empty">No sample recordings available.</p>'
              : `
            <p class="meta hr-stream-note">0 Live Streams Active · Sample monitoring view</p>
            <div class="hr-monitor-grid">${
              list.length && current
                ? list
                    .map(
                      (person) => `<article class="panel hr-monitor">
              <div><strong>Capture not running</strong><p>Sample status · No device connected</p></div>
              <footer><strong>${escape(person.name)}</strong><span class="hr-badge">No Capture</span></footer></article>`,
                    )
                    .join("")
                : '<p class="hr-empty">No sample activity for this selection.</p>'
            }</div>`
          }`;
      }
    }

    hrAction(action, key) {
      const dialog = this.shadowRoot.querySelector(".hr-dialog");
      const number = Number(key);
      const person = this.hr.employees.find((item) => item.id === number);
      const department = this.hr.departments.find((item) => item.id === number);
      const labels = {
        "team-filter": "teamDepartment",
        period: "period",
        "monitor-tab": "monitorTab",
      };
      if (action === "close") {
        dialog.close();
        return;
      }
      if (labels[action]) {
        this.hr[labels[action]] = key;
        this.render();
        [...this.shadowRoot.querySelectorAll("[data-hr]")]
          .find(
            (button) =>
              button.dataset.hr === action && button.dataset.key === key,
          )
          ?.focus();
        return;
      }
      if (action === "access" && person?.role === "Employee") {
        person.active = !person.active;
        this.render(
          person.active
            ? "Demo login access enabled."
            : "Demo login access disabled.",
        );
        return;
      }
      if (action === "approve" || action === "reject") {
        const request = this.hr.leaves.find(
          (item) => item.id === number && item.status === "Pending",
        );
        if (request) {
          request.status = action === "approve" ? "Approved" : "Rejected";
          this.render(
            "Sample leave request " + request.status.toLowerCase() + ".",
          );
        }
        return;
      }
      if (action === "refresh") {
        this.renderHrResults();
        this.shadowRoot.querySelector(".helper").textContent =
          "Sample monitoring view refreshed.";
        return;
      }
      if (action === "export") {
        const { rows } = this.hrAttendance();
        const csvCell = (value) => {
          const text = String(value)
            .replace(/^[\s\x00-\x1f]*[=+@-]/, "'$&")
            .replace(/"/g, '""');
          return '"' + text + '"';
        };
        const records = [
          ["Employee", "Date", "Status"],
          ...rows.flatMap(({ person, logs }) =>
            logs.map(({ day, status }) => [person.name, day, status]),
          ),
        ];
        const href = URL.createObjectURL(
          new Blob(
            [
              records
                .map((record) => record.map(csvCell).join(","))
                .join("\r\n"),
            ],
            { type: "text/csv" },
          ),
        );
        const link = document.createElement("a");
        link.href = href;
        link.download = "sample-attendance.csv";
        link.click();
        setTimeout(() => URL.revokeObjectURL(href), 1000);
        return;
      }
      if (action === "columns" || (action === "attendance-log" && person)) {
        const title =
          action === "columns"
            ? department
              ? department.name + " Columns"
              : "Workspace Default Columns"
            : person.name + " Attendance Log";
        const logs =
          this.hrAttendance().rows.find((row) => row.person.id === number)
            ?.logs ?? [];
        const details =
          action === "columns"
            ? `<ol class="queue hr-column-list">${taskStates.map((state) => `<li>${state}</li>`).join("")}</ol>`
            : this.hrTable(
                ["Date", "Status"],
                logs.map(({ day, status }) => [day, status]),
                "No logs for this period.",
              );
        dialog.innerHTML = `<h3 id="hr-dialog-title">${escape(title)}</h3>${details}<div class="actions"><button type="button" data-hr="close">Close</button></div>`;
        dialog.showModal();
        return;
      }
      let title;
      let fields;
      if (action === "employee") {
        title = person ? "Edit User" : "Add User";
        fields = `<label>Full name <input class="field" name="name" maxlength="55" required></label>
          <label>Sample email (optional) <input class="field" name="email" type="email" maxlength="80" placeholder="name@example.invalid"></label>
          <label>Department <select class="field" name="department">${option("No Department", 0)}${this.hr.departments.map((item) => option(escape(item.name), item.id)).join("")}</select></label>`;
      } else if (action === "department") {
        title = department ? "Edit Department" : "Add Department";
        fields =
          '<label>Department name <input class="field" name="name" maxlength="50" required></label>';
      } else if (action === "holiday") {
        title = "Add Holiday";
        fields =
          '<label>Holiday name <input class="field" name="name" maxlength="60" required></label><label>Date <input class="field" type="date" name="holiday-date" required></label>';
      } else return;
      dialog.innerHTML = `<form class="hr-form" data-kind="${action}" data-id="${number || 0}">
        <h3 id="hr-dialog-title">${title}</h3>${fields}
        <div class="actions"><button type="button" data-hr="close">Cancel</button><button type="submit" class="primary">Save</button></div></form>`;
      const form = dialog.querySelector("form");
      if (action === "employee") {
        form.elements.name.value = person?.name ?? "";
        form.elements.email.value = person?.email ?? "";
        form.elements.department.value = String(person?.department ?? 0);
      } else if (action === "department") {
        form.elements.name.value = department?.name ?? "";
      }
      dialog.showModal();
    }

    saveHr(event) {
      event.preventDefault();
      const form = event.target;
      const data = new FormData(form);
      const { kind, id } = form.dataset;
      const name = String(data.get("name")).trim();
      let message;
      if (!name) {
        form.elements.name.focus();
        return;
      }
      if (kind === "employee") {
        const current = this.hr.employees.find(
          (person) => person.id === Number(id),
        );
        const values = {
          name,
          email: String(data.get("email")).trim(),
          department: Number(data.get("department")),
        };
        if (current) Object.assign(current, values);
        else
          this.hr.employees.push({
            ...values,
            id: this.hr.nextEmployee++,
            role: "Employee",
            active: true,
            joined: workDate.format(demoDate),
          });
        this.hr.teamDepartment = "all";
        message = "Sample user saved.";
      } else if (kind === "department") {
        const current = this.hr.departments.find(
          (item) => item.id === Number(id),
        );
        if (current) current.name = name;
        else this.hr.departments.push({ name, id: this.hr.nextDepartment++ });
        message = "Sample department saved.";
      } else if (kind === "holiday") {
        const date = String(data.get("holiday-date"));
        if (this.hr.holidays.some((holiday) => holiday.date === date)) {
          form.elements["holiday-date"].setCustomValidity(
            "A holiday already exists for this date.",
          );
          form.elements["holiday-date"].reportValidity();
          return;
        }
        this.hr.holidays.push({ title: name, date });
        this.hr.holidayYear = Number(date.slice(0, 4));
        message = "Sample holiday saved.";
      } else return;
      this.hr.query[this.view] = "";
      this.shadowRoot.querySelector(".hr-dialog").close();
      this.render(message);
    }

    demoEndpoint(kind) {
      return kind === "claude"
        ? "https://crm.example.invalid/mcp"
        : "https://crm.example.invalid/api/capture/leads/demo-token-" +
            this.connectivity.tokenVersion;
    }

    renderConnectivity(content) {
      if (this.view === "templates") {
        const { mailbox, mailMode, automation, templates } = this.connectivity;
        content.innerHTML = `
          ${mailbox ? "" : '<p class="connect-notice">Email sending is not configured. Set it up in Email Sending & Mailboxes below.</p>'}
          <section class="panel connect-panel" aria-label="Email Sending & Mailboxes">
            <div class="panel-head"><div><h3>Email Sending &amp; Mailboxes</h3><p class="meta">Choose a mailbox for leads, invoices and SLAs.</p></div>
              <span class="sample">${mailbox ? escape(mailbox) : "No mailbox connected"}</span></div>
            <div class="connect-choices">${[
              ["Gmail", "Sign in with Gmail", "Try the Gmail mailbox setup."],
              ["SMTP", "SMTP app password", "Try the fallback mailbox setup."],
            ]
              .map(
                ([key, title, hint]) => `
              <button type="button" data-connect="mail-mode" data-key="${key}" aria-pressed="${mailMode === key}"><strong>${title}</strong><small>${hint}</small></button>
            `,
              )
              .join("")}</div>
            <form class="connect-form connect-mail" data-kind="mailbox">
              <label>Account label (optional) <input class="field" name="label" maxlength="45" placeholder="e.g. Marketing mailbox"></label>
              <button class="primary" type="submit">${mailMode === "Gmail" ? "Connect Gmail account" : "Save SMTP mailbox"}</button>
              <p class="meta">Demo setup only. Use a sample label.</p>
            </form>
            ${mailbox ? '<button type="button" data-connect="disconnect">Disconnect sample mailbox</button>' : ""}
          </section>
          <section class="panel connect-panel" aria-label="Lead Email Automation">
            <div class="panel-head"><div><h3>Lead Email Automation</h3><p class="meta">Choose when the lead email is triggered.</p></div></div>
            <div class="connect-choices automation">${[
              "Off",
              "When a lead is added",
              "After the AI call hangs up",
            ]
              .map(
                (label) => `
              <button type="button" data-connect="automation" data-key="${label}" aria-pressed="${automation === label}"><strong>${label}</strong></button>`,
              )
              .join("")}</div>
          </section>
          ${["Invoice", "SLA", "Payment"]
            .map(
              (group) => `
            <section class="panel connect-panel" aria-label="${group} templates"><h3>${group}</h3><ul class="queue">
              ${templates
                .map((item, index) =>
                  item.group === group
                    ? `<li class="row"><strong>${item.title}</strong>
                <button type="button" data-connect="template" data-key="${index}" aria-label="Edit ${item.title}">Edit</button></li>`
                    : "",
                )
                .join("")}
            </ul></section>`,
            )
            .join("")}`;
        return;
      }

      const { channels, search } = this.connectivity;
      const total = Object.values(channels).reduce(
        (sum, source) => sum + (source.count ?? 0),
        0,
      );
      content.innerHTML = `
        <p class="connect-capture-total"><span class="sample">${total} ${total === 1 ? "lead" : "leads"} auto-captured</span></p>
        ${[
          [
            "webhook",
            "Universal Webhook",
            "Send leads from tools such as Zapier, Make or n8n.",
          ],
          [
            "claude",
            "Connect to Claude",
            "Preview the custom connector setup.",
          ],
        ]
          .map(
            ([key, title, hint]) => `
          <section class="connect-endpoint" aria-label="${title}"><h3>${title}</h3><p>${hint}</p>
            <div class="connect-code"><code>${this.demoEndpoint(key)}</code><button type="button" data-connect="copy" data-key="${key}" aria-label="Copy ${title} demo URL">Copy</button></div>
            ${key === "webhook" ? '<div class="connect-end-actions"><button type="button" data-connect="rotate">Rotate demo token</button><button type="button" data-connect="capture" data-key="Universal Webhook">Capture Sample Lead</button></div>' : ""}
          </section>`,
          )
          .join("")}
        <div class="connect-source-totals">${leadChannels.map(([name, , , color, mark]) => `<div class="panel"><span class="connect-icon" data-color="${color}">${mark}</span><div><strong>${channels[name]?.count ?? 0}</strong><small>${name}</small></div></div>`).join("")}</div>
        <div class="panel-head connect-filter"><h3>Configure Lead Sources</h3>
          <input class="field filter" name="channel-search" type="search" aria-label="Search lead sources" placeholder="Search lead sources..."></div>
        <div class="connect-channels"></div>
        <section class="panel connect-panel" aria-label="Gmail Lead Capture">
          <div class="panel-head"><div><h3>Gmail Lead Capture</h3><p class="meta">Gmail Lead Extractor · Enquiry emails to CRM leads</p></div><span class="sample">${channels.Gmail?.enabled ? "Demo connected" : "Off"}</span></div>
          <button type="button" data-connect="${channels.Gmail?.enabled ? "capture" : "setup"}" data-key="Gmail" class="primary">${channels.Gmail?.enabled ? "Capture Sample Gmail Lead" : "Connect Gmail account"}</button>
        </section>
        <section class="panel connect-panel" aria-label="Email Automation"><h3>Email Automation</h3><p class="meta">Manage the sending mailbox from Email/WhatsApp Templates.</p>
          <button type="button" data-view="templates">Open Email/WhatsApp Templates</button></section>
        <section class="panel connect-panel capture-steps" aria-label="How Auto-Capture Works"><h3>How Auto-Capture Works</h3>
          <ol><li>Lead fills a form</li><li>Webhook fires</li><li>Lead is created</li><li>Auto-assigned</li></ol></section>`;
      content.querySelector("[name=channel-search]").value = search;
      this.renderChannels();
    }

    renderChannels() {
      const container = this.shadowRoot.querySelector(".connect-channels");
      const search = this.connectivity.search.trim().toLowerCase();
      const matches = leadChannels.filter((details) =>
        details.slice(0, 3).join(" ").toLowerCase().includes(search),
      );
      const { channels } = this.connectivity;
      container.innerHTML =
        matches
          .map(([name, desc, body, color, mark]) => {
            const source = channels[name];
            return `<article class="panel connect-channel" data-color="${color}">
          <div class="panel-head"><div class="connect-channel-name"><span class="connect-icon" data-color="${color}">${mark}</span>
            <div><h3>${name}</h3><p class="meta">${desc}</p></div></div><span class="source-state">${source?.enabled ? "Enabled" : "Inactive"}</span></div>
          <p class="meta">${body}</p><p class="meta"><strong>${source?.count ?? 0}</strong> leads captured</p>
          <div class="connect-channel-actions">
            <button type="button" data-connect="setup" data-key="${name}" aria-label="${source ? "Edit" : "Setup"} ${name}">${source ? "Edit" : "Setup"}</button>
            <button type="button" data-connect="toggle" data-key="${name}" aria-label="${source?.enabled ? "Disable" : "Enable"} ${name}" ${!source ? "disabled" : ""}>${source?.enabled ? "Disable" : "Enable"}</button>
            ${source?.enabled ? `<button type="button" class="primary" data-connect="capture" data-key="${name}" aria-label="Capture sample lead from ${name}">Capture Sample</button>` : ""}
          </div></article>`;
          })
          .join("") +
        ("meta ads dashboard campaigns analytics".includes(search)
          ? '<article class="panel connect-channel" data-color="blue"><h3>Meta Ads Dashboard</h3><p class="meta">Campaigns &amp; Analytics</p><button type="button" data-connect="meta-dashboard">Open Dashboard</button></article>'
          : "");
      if (!container.innerHTML)
        container.textContent = "No matching lead sources.";
    }

    async connectAction(action, key) {
      const { channels, templates } = this.connectivity;
      const dialog = this.shadowRoot.querySelector(".connect-dialog");
      if (action === "close") {
        dialog.close();
      } else if (action === "copy") {
        try {
          await navigator.clipboard.writeText(this.demoEndpoint(key));
          this.shadowRoot.querySelector(".helper").textContent =
            "Demo URL copied.";
        } catch {
          this.shadowRoot.querySelector(".helper").textContent =
            "Copy is unavailable. Select the demo URL to copy it.";
        }
      } else if (action === "rotate") {
        this.connectivity.tokenVersion++;
        this.render("Demo token rotated.");
      } else if (action === "capture") {
        this.captureSample(key);
      } else if (action === "toggle" && Object.hasOwn(channels, key)) {
        channels[key].enabled = !channels[key].enabled;
        this.render(
          key +
            (channels[key].enabled
              ? " enabled in the demo."
              : " disabled in the demo."),
        );
      } else if (
        action === "setup" &&
        (key === "Gmail" || leadChannels.some(([name]) => name === key))
      ) {
        dialog.innerHTML = `<form class="connect-form" data-kind="channel" data-key="${key}"><h3 id="connect-dialog-title">${key} setup</h3>
          <p class="meta">Use a sample label to configure this source in the demo.</p>
          <label>Source label <input class="field" name="label" maxlength="45" value="${escape(channels[key]?.label ?? key)}" required></label>
          <div class="actions"><button type="button" data-connect="close">Cancel</button><button class="primary" type="submit">Save Setup</button></div></form>`;
        dialog.showModal();
      } else if (action === "template" && templates[key]) {
        const record = templates[key];
        dialog.innerHTML = `<form class="connect-form" data-kind="template" data-key="${key}"><h3 id="connect-dialog-title">${record.title}</h3>
          <label>Subject <input class="field" name="subject" maxlength="120" value="${escape(record.subject)}" required></label>
          <label>Message <textarea class="field" name="body" rows="5" maxlength="800" required>${escape(record.body)}</textarea></label>
          <div class="actions"><button type="button" data-connect="close">Cancel</button><button class="primary" type="submit">Save Template</button></div></form>`;
        dialog.showModal();
      } else if (action === "mail-mode") {
        this.connectivity.mailMode = key;
        this.render();
      } else if (action === "automation") {
        this.connectivity.automation = key;
        this.render("Sample automation saved: " + key + ".");
      } else if (action === "disconnect") {
        this.connectivity.mailbox = null;
        this.render("Sample mailbox disconnected.");
      } else if (action === "meta-dashboard") {
        dialog.innerHTML = `<h3 id="connect-dialog-title">Meta Ads Dashboard</h3><p>${channels["Meta Lead Ads"]?.count ?? 0} sample leads captured.</p>
          <div class="actions"><button type="button" data-connect="close">Close</button></div>`;
        dialog.showModal();
      }
    }

    captureSample(source) {
      const { channels } = this.connectivity;
      if (source !== "Universal Webhook" && !channels[source]?.enabled) return;
      const record = (channels[source] ??= { enabled: true, count: 0 });
      record.count++;
      this.leads.push({
        id: this.nextId++,
        name: source + " Sample " + record.count,
        source,
        stage: 0,
        age: 0,
        done: false,
        followup: "",
      });
      this.render("Sample lead captured. Find it in Sales → Enquiry.");
    }

    saveConnectivity(event) {
      event.preventDefault();
      const form = event.target;
      const { kind, key } = form.dataset;
      const data = new FormData(form);
      const label = String(data.get("label") ?? "").trim();
      const { channels, templates, mailMode } = this.connectivity;
      let message;
      if (kind === "channel") {
        channels[key] = {
          ...channels[key],
          label: label || key,
          enabled: key === "Gmail" || Boolean(channels[key]?.enabled),
          count: channels[key]?.count ?? 0,
        };
        message = key + " demo setup saved.";
      } else if (kind === "mailbox") {
        this.connectivity.mailbox = label || mailMode + " demo mailbox";
        message = "Sample mailbox connected.";
      } else if (kind === "template" && templates[key]) {
        templates[key].subject = String(data.get("subject")).trim();
        templates[key].body = String(data.get("body")).trim();
        message = "Template saved in the demo.";
      } else return;
      this.shadowRoot.querySelector(".connect-dialog").close();
      this.render(message);
    }

    renderDiscovery(content) {
      const { title, placeholder, example } = discovery[this.view];
      content.innerHTML = `
        <section class="panel discovery-panel" aria-label="${title} search">
          <form class="discovery-search">
            <input class="field" name="lookup" type="search" aria-label="Search ${title}" placeholder="${escape(placeholder)}" maxlength="100" required>
            <button type="submit" class="primary">${title === "Generate Leads" ? "Generate Leads" : "Search LinkedIn Leads"}</button>
          </form>
          <p class="meta discovery-example">Try: ${example} · Sample results</p>
        </section>
        <div class="discovery-results"></div>`;
      const search = this.searches[this.view];
      if (search !== undefined)
        content.querySelector("[name=lookup]").value = search;
      this.renderDiscoveryResults();
    }

    searchDiscovery(event) {
      event.preventDefault();
      const input = event.target.elements.lookup;
      const query = input.value.trim();
      if (!query) {
        this.shadowRoot.querySelector(".helper").textContent =
          "Enter a business and city, or a role and city.";
        input.focus();
        return;
      }
      this.searches[this.view] = query;
      this.renderDiscoveryResults();
    }

    matchingResults() {
      const query = this.searches[this.view] ?? "";
      const records = discovery[this.view].records;
      const searchable =
        this.view === "google" && this.tourSample
          ? [...records, [tourLeadKey, tourCompany, "Design studio", "Mumbai"]]
          : records;
      return filterDiscovery(searchable, query, this.view === "google");
    }

    renderDiscoveryResults(message) {
      const root = this.shadowRoot;
      const target = root.querySelector(".discovery-results");
      const { source } = discovery[this.view];
      const saved = this.leads.filter(
        (lead) => lead.importKey && lead.source === source,
      );
      const savedKeys = new Set(saved.map((lead) => lead.importKey));
      const searched = this.searches[this.view] !== undefined;
      const matches = searched ? this.matchingResults() : [];
      target.innerHTML = `
        ${
          searched
            ? `<section class="panel" aria-label="Sample search results">
          <div class="panel-head"><h3>Search results</h3><span class="meta">${matches.length} found</span></div>
          ${
            matches.length
              ? `<ul class="queue result-list">${matches
                  .map(
                    ([key, name, detail, city]) => `
            <li><label><input type="checkbox" name="result" value="${key}" ${savedKeys.has(key) ? "disabled checked" : ""} aria-label="Select ${name}">
              <span><strong>${name}</strong><small>${detail} · ${city}</small></span>${savedKeys.has(key) ? '<span class="sample">Saved</span>' : ""}
            </label></li>`,
                  )
                  .join("")}</ul><div class="actions result-actions">
              <span class="meta selection-count">0 selected</span><button type="button" data-action="save-results" class="primary" disabled>Save</button>
            </div>`
              : '<p class="empty">No sample leads found. Try the example search above.</p>'
          }
        </section>`
            : ""
        }
        ${
          saved.length
            ? `<section class="panel" aria-label="Saved leads"><div class="panel-head"><h3>Saved leads</h3><span class="meta">${saved.length} saved</span></div>
          <ul class="queue">${saved.map((lead) => `<li class="row"><strong>${escape(lead.name)}</strong><span class="meta">${source}</span></li>`).join("")}</ul>
        </section>`
            : ""
        }`;
      root.querySelector(".helper").textContent =
        message ?? (searched ? `${matches.length} sample results.` : "");
    }

    selectedKeys() {
      return new Set(
        [
          ...this.shadowRoot.querySelectorAll(
            '[name="result"]:checked:not(:disabled)',
          ),
        ].map((input) => input.value),
      );
    }

    updateSelection() {
      const count = this.selectedKeys().size;
      this.shadowRoot.querySelector('[data-action="save-results"]').disabled =
        count === 0;
      this.shadowRoot.querySelector(".selection-count").textContent =
        count + " selected";
    }

    saveDiscovery() {
      const keys = this.selectedKeys();
      const selected = this.matchingResults().filter(
        ([key]) =>
          keys.has(key) && !this.leads.some((lead) => lead.importKey === key),
      );
      if (!selected.length) return;
      for (const [key, name] of selected) {
        if (key === tourLeadKey) {
          this.leads.find(({ id }) => id === this.tourSample.lead).importKey =
            key;
          continue;
        }
        this.leads.push({
          id: this.nextId++,
          importKey: key,
          name,
          source: discovery[this.view].source,
          stage: 0,
          age: 0,
          followup: "",
          done: false,
        });
      }
      this.renderDiscoveryResults(
        selected.length +
          (selected.length === 1 ? " lead saved." : " leads saved."),
      );
      this.shadowRoot
        .querySelector('[aria-label="Saved leads"]')
        .setAttribute("tabindex", "-1");
      this.shadowRoot.querySelector('[aria-label="Saved leads"]').focus();
    }

    renderOverview() {
      const today = dateValue(demoDate);
      const bounds = {
        today: [today, today],
        month: [dateValue(firstOfMonth()), today],
        year: [demoDate.getUTCFullYear() + "-01-01", today],
        custom: [this.from, this.to],
      };
      const [start, end] = bounds[this.period];
      const matching = this.leads.filter((lead) => {
        const date = dateValue(dateFor(lead.age));
        return date >= start && date <= end;
      });
      const sum = matching.reduce((total, lead) => total + revenue(lead), 0);
      const metrics = [
        [
          "wallet",
          "Total Revenue",
          inr.format(sum),
          "Selected period",
          "Won deals",
          "blue",
        ],
        [
          "users",
          "Total Leads",
          matching.length,
          "Selected period",
          "All sources",
          "violet",
        ],
        [
          "sprint",
          "Active Sprints",
          this.work.sprints.filter((sprint) => sprint.state === "Active")
            .length,
          "Sprint status",
          "In progress",
          "orange",
        ],
        [
          "alert",
          "Overdue Follow-ups",
          matching.filter((lead) => pending(lead) && lead.age > 0).length,
          "Requires action",
          "Pending",
          "red",
        ],
        [
          "check",
          "Tasks Completed",
          matching.filter((lead) => lead.done).length,
          "Selected period",
          "Follow-ups",
          "mint",
        ],
        [
          "tasks",
          "Deals Awaiting Sprint",
          matching.filter((lead) => lead.stage === 3 && !lead.sprint).length,
          "Awaiting setup",
          "Converted",
          "violet",
        ],
      ];
      this.shadowRoot.querySelector(".metrics").innerHTML = metrics
        .map(metric)
        .join("");
      this.renderCharts(matching, start, end, sum);
    }

    renderCharts(matching, start, end, total) {
      const first = new Date(start).getTime();
      const last = new Date(end).getTime();
      const ceiling = total || 1000;
      const compact = new Intl.NumberFormat("en-IN", {
        notation: "compact",
        maximumFractionDigits: 1,
      });
      const points = Array.from({ length: 5 }, (_, i) => {
        const cutoff =
          first + Math.floor((((last - first) / dayMs) * i) / 4) * dayMs;
        const amount = matching
          .filter((lead) => dateFor(lead.age).getTime() <= cutoff)
          .reduce((sum, lead) => sum + revenue(lead), 0);
        return {
          x: 58 + 143 * i,
          y: 126 - (110 * amount) / ceiling,
          label: shortDate.format(new Date(cutoff)),
          amount,
        };
      });
      const months = Array.from({ length: this.monthRange }, (_, i) => {
        const date = firstOfMonth(this.monthRange - i - 1);
        const prefix = dateValue(date).slice(0, 7);
        const leads = this.leads.filter((lead) =>
          dateValue(dateFor(lead.age)).startsWith(prefix),
        );
        return {
          label: monthName.format(date),
          count: leads.length,
          won: leads.filter((lead) => lead.stage === 3).length,
        };
      });
      const maxCount = Math.max(1, ...months.map((entry) => entry.count));
      this.shadowRoot.querySelector(".dashboard-charts").innerHTML = `
        <section class="panel revenue" id="revenue-trend" tabindex="-1" aria-label="Revenue trend">
          <div class="chart-header"><h3>${icon("chart")} Revenue Trend</h3><p class="meta">Cumulative revenue for the selected period</p></div>
          <svg class="plot" viewBox="0 0 648 153" role="img" aria-label="Revenue trend ending at ${inr.format(total)}">
            ${[1, 0.75, 0.5, 0.25, 0]
              .map(
                (step) => `
              <line x1="58" x2="630" y1="${126 - 110 * step}" y2="${126 - 110 * step}" />
              <text x="50" y="${130 - 110 * step}" text-anchor="end">₹${compact.format(ceiling * step)}</text>`,
              )
              .join("")}
            <polyline points="${points.map(({ x, y }) => x + "," + y).join(" ")}" fill="none" stroke="#00a9ca" stroke-width="2.5" />
            ${points
              .map(
                ({ x, y, label, amount }, i) => `
              <circle cx="${x}" cy="${y}" r="3" fill="#00a9ca"><title>${label}: ${inr.format(amount)}</title></circle>
              <text x="${x}" y="146" text-anchor="middle">${start === end && i !== 0 ? "" : label}</text>`,
              )
              .join("")}
          </svg>
        </section>
        <div class="chart-grid">
          <section class="panel" aria-label="Monthly leads versus conversions">
            <div class="chart-header paired"><div><h3>${icon("chart")} Monthly Leads vs Conversions</h3><p class="meta">Generated leads vs converted deals</p></div>
              <div class="range" aria-label="Monthly chart range">${[3, 6, 12].map((n) => `<button type="button" data-months="${n}" aria-pressed="${this.monthRange === n}" aria-label="${n} months">${n}M</button>`).join("")}</div>
            </div>
            <div class="monthly" style="--months:${this.monthRange}">
              ${months
                .map(
                  ({
                    label,
                    count,
                    won,
                  }) => `<div class="month" aria-label="${label}: ${count} leads, ${won} converted" role="group">
                <div class="bars" aria-hidden="true"><i title="${count} leads" style="height:${(count * 100) / maxCount}%"></i><i title="${won} converted" style="height:${(won * 100) / maxCount}%"></i></div><small>${label}</small>
              </div>`,
                )
                .join("")}
            </div>
            <div class="chart-key"><span>Generated leads</span><span>Converted deals</span></div>
          </section>
          <section class="panel" aria-label="Lead source distribution">
            <div class="chart-header"><h3>${icon("users")} Lead Source Distribution</h3><p class="meta">Channel acquisition breakdown</p></div>
            <div class="source-list">${
              matching.length
                ? sources
                    .filter((source) =>
                      matching.some((lead) => lead.source === source),
                    )
                    .map((source) => {
                      const count = matching.filter(
                        (lead) => lead.source === source,
                      ).length;
                      return `<div class="source-row"><span>${source}</span><strong>${count}</strong><meter min="0" max="${matching.length}" value="${count}" aria-label="${source} lead count"></meter></div>`;
                    })
                    .join("")
                : '<p class="empty">No lead source data available for this period.</p>'
            }</div>
          </section>
        </div>
        ${this.renderReporting(matching, start, end)}`;
    }

    renderReporting(matching, start, end) {
      const won = matching.filter((lead) => lead.stage === 3);
      const reps = team
        .map((rep, index) => {
          const assigned = matching.filter(
            (lead) => (lead.id - 1) % team.length === index,
          );
          return {
            ...rep,
            conversions: assigned.filter((lead) => lead.stage === 3).length,
          };
        })
        .sort((a, b) => b.conversions - a.conversions);
      const selectedCalls = calls.filter(({ age }) => {
        const date = dateValue(dateFor(age));
        return date >= start && date <= end;
      });
      const duration = selectedCalls.reduce(
        (total, call) => total + call.minutes,
        0,
      );
      const interested = selectedCalls.filter((call) => call.interested).length;
      const paid = won.filter((lead) => lead.invoice === "paid");
      const outstanding = won.filter((lead) => lead.invoice === "outstanding");
      return `
        <section class="panel" aria-label="Team performance">
          <div class="chart-header"><h3>${icon("users")} Team Performance</h3><p class="meta">Top agents by conversions</p></div>
          <table><thead><tr><th scope="col">Rank</th><th scope="col">Employee</th><th scope="col">Department</th><th scope="col">Conversions</th></tr></thead>
            <tbody>${reps.map((rep, index) => `<tr><td>#${index + 1}</td><td>${rep.name}</td><td>${rep.department}</td><td>${rep.conversions} won</td></tr>`).join("")}</tbody>
          </table>
        </section>
        <section aria-label="AI agent performance overview">
          <div class="chart-header"><h3>${icon("chart")} AI Agent Performance Overview</h3></div>
          <div class="metrics reporting-metrics">${[
            [
              "clock",
              "Total AI Calls",
              selectedCalls.length,
              "Selected period",
              "Calls",
              "blue",
            ],
            [
              "clock",
              "AI Speaking Hours",
              (duration / 60).toFixed(2) + "h",
              "Total talk time",
              "Call time",
              "blue",
            ],
            [
              "users",
              "AI Interested Leads",
              interested,
              "Call outcomes",
              "Interested",
              "mint",
            ],
          ]
            .map(metric)
            .join("")}</div>
        </section>
        <section class="panel" id="invoice-summary" tabindex="-1" aria-label="Invoice summary">
          <div class="chart-header"><h3>${icon("wallet")} Invoice Summary</h3><p class="meta">Sample invoices for converted deals</p></div>
          <div class="invoice-grid">${[
            ["Paid Total", paid, "mint"],
            ["Partial Total", [], "orange"],
            ["Outstanding (Sent)", outstanding, "blue"],
          ]
            .map(
              ([label, invoices, color]) => `
            <div data-color="${color}"><span>${label}</span><strong>${inr.format(invoices.reduce((sum, lead) => sum + revenue(lead), 0))}</strong><small>${invoices.length} invoices</small></div>`,
            )
            .join("")}</div>
        </section>`;
    }

    renderBoard() {
      const query = this.query.trim().toLowerCase();
      const filtered = this.leads.filter(
        (lead) =>
          (!lead.importKey || lead.importKey === tourLeadKey) &&
          [lead.name, lead.source].some((value) =>
            value.toLowerCase().includes(query),
          ),
      );
      this.shadowRoot.querySelector(".board").innerHTML = stages
        .map((stage, index) => {
          const cards = filtered.filter((lead) => lead.stage === index);
          return `<section class="column" aria-label="${stage}">
          <h3>${stage} <span>${cards.length}</span></h3>
          ${
            cards.length
              ? cards
                  .map(
                    (lead) => `
            <button type="button" class="lead" data-action="edit" data-id="${lead.id}">
              <strong>${escape(lead.name)}</strong><span class="meta">${escape(lead.source)}</span>
            </button>`,
                  )
                  .join("")
              : '<p class="empty">No leads</p>'
          }
        </section>`;
        })
        .join("");
    }

    open(lead) {
      const root = this.shadowRoot;
      const dialog = root.querySelector("dialog");
      const form = dialog.querySelector("form");
      this.editing = lead ?? null;
      root.querySelector("#demo-editor-title").textContent = lead
        ? "Edit sample lead"
        : "Add sample lead";
      form.elements.company.value = lead?.name ?? "";
      form.elements.company.setCustomValidity("");
      form.elements.source.value = lead?.source ?? sources[0];
      form.elements.stage.value = String(lead?.stage ?? 0);
      const catalog = this.admin.catalog;
      const selection = lead?.product;
      const archived =
        selection && !catalog.some(({ id }) => id === selection.id);
      form.elements["lead-product"].innerHTML =
        option("Select a product", "") +
        catalog.map(({ id, name }) => option(escape(name), id)).join("") +
        (archived
          ? option(escape(selection.name) + " (archived)", selection.id)
          : "");
      form.elements["lead-product"].value = selection?.id ?? "";
      form.elements.amount.value = lead?.amount ?? "";
      form.elements.followup.value = lead?.followup ?? "";
      dialog.showModal();
    }

    save(event) {
      event.preventDefault();
      const form = event.currentTarget;
      const name = form.elements.company.value.trim();
      if (!name) {
        form.elements.company.setCustomValidity("Enter a sample company name.");
        form.elements.company.reportValidity();
        return;
      }
      const existing = this.editing;
      const productId = Number(form.elements["lead-product"].value);
      const product =
        productId === existing?.product?.id
          ? existing.product
          : this.admin.catalog.find(({ id }) => id === productId);
      const followup = form.elements.followup.value.trim();
      const lead = {
        ...existing,
        id: existing?.id ?? this.nextId++,
        age: existing?.age ?? 0,
        name,
        source: form.elements.source.value,
        stage: Number(form.elements.stage.value),
        amount: Number(form.elements.amount.value),
        product,
        followup,
        done: Boolean(existing?.done && existing.followup === followup),
      };
      this.leads = existing
        ? this.leads.map((item) => (item.id === lead.id ? lead : item))
        : [...this.leads, lead];
      this.admin.audit.unshift([
        "Demo Admin",
        existing ? "LEAD UPDATED" : "LEAD CREATED",
        lead.name,
      ]);
      this.view = "leads";
      this.query = "";
      this.shadowRoot.querySelector("dialog").close();
      this.render(lead.name + " saved in " + stages[lead.stage] + ".");
      const savedLead = this.shadowRoot.querySelector(
        '[data-action="edit"][data-id="' + lead.id + '"]',
      );
      if (savedLead?.hasAttribute("data-tour-target"))
        this.revealTourTarget(true);
      else savedLead?.focus();
    }
  }
  customElements.define(tag, BizgenixCrmDemo);
})();
