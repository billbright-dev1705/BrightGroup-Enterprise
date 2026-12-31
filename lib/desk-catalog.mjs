// Shared by the form, demo and server validator. Preserve existing service codes.
export const catalog={
  "HW – Hardware": {
    "Computer": [
      "Laptop",
      "Desktop",
      "Display",
      "Battery"
    ],
    "Accessories": [
      "Keyboard",
      "Mouse",
      "Scanner",
      "Dock"
    ]
  },
  "SW – Software": {
    "Applications": [
      "Installation",
      "Crash",
      "Update",
      "Licence"
    ],
    "Productivity": [
      "Email",
      "Calendar",
      "Office suite"
    ]
  },
  "NW – Networking": {
    "Connectivity": [
      "Wi-Fi",
      "LAN",
      "Internet",
      "VPN"
    ],
    "Infrastructure": [
      "Router",
      "Switch",
      "Access point",
      "DNS"
    ]
  },
  "IA – Identity and access": {
    "Account": [
      "Unlock",
      "Password",
      "Multi-factor authentication"
    ],
    "Permissions": [
      "New access",
      "Change access",
      "Remove access"
    ]
  },
  "SE – Security": {
    "Endpoint": [
      "Malware alert",
      "Device loss",
      "Patch"
    ],
    "Messaging": [
      "Phishing",
      "Spam"
    ]
  },
  "DC – Servers and storage": {
    "Compute": [
      "Virtual machine",
      "Physical server",
      "Capacity"
    ],
    "Storage": [
      "Shared drive",
      "Disk",
      "Backup"
    ]
  },
  "CL – Cloud": {
    "Hosting": [
      "Availability",
      "Deployment",
      "Capacity"
    ],
    "Data": [
      "Database",
      "Object storage"
    ]
  },
  "PR – Printer": {
    "Printing": [
      "Paper jam",
      "Print quality",
      "Toner",
      "Driver"
    ],
    "Scanning": [
      "Scan to email",
      "Connectivity"
    ]
  },
  "DR – Data recovery": {
    "Recovery": [
      "File restore",
      "Drive recovery"
    ]
  },
  "DM – Data migration": {
    "Migration": [
      "Device transfer",
      "Mailbox",
      "Data export"
    ]
  },
  "OS – OS installation": {
    "Platform": [
      "Windows",
      "Linux",
      "macOS"
    ]
  },
  "RM – Remote": {
    "Support": [
      "Remote access",
      "Configuration"
    ]
  },
  "PM – Preventive maintenance": {
    "Maintenance": [
      "Health check",
      "Cleaning",
      "Patch review"
    ]
  },
  "IN – Installation": {
    "Setup": [
      "Office move",
      "New workstation",
      "Peripheral"
    ]
  },
  "WA – Warranty": {
    "Vendor": [
      "Return",
      "Replacement",
      "Claim"
    ]
  },
  "HR – Employee services": {
    "Lifecycle": [
      "Onboarding",
      "Transfer",
      "Offboarding"
    ]
  }
}
export const kinds=['Computer','Phone','Network','Printer','Server','Software','Peripheral','Other']
export const conditions=['In stock','In use','In repair','Retired']
export const workTypes=['Incident','Service request','Problem','Change','Major incident','Release']
export const categories=Object.keys(catalog)
export function validPath(category,subcategory='',item=''){
 if(!Object.hasOwn(catalog,category))return false
 if(!subcategory)return !item
 return Object.hasOwn(catalog[category],subcategory)&&(!item||catalog[category][subcategory].includes(item))
}
export function suggestedPriority(impact,urgency){
 const rank=['Low','Medium','High','Urgent']
 const score=rank.indexOf(impact)+rank.indexOf(urgency)
 return rank[score>=5?3:score>=3?2:score>=1?1:0]
}
