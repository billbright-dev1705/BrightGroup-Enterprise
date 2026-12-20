// Shared by the marketing selector, merchant settings and server validation.
export const industries=[
 ['Small business','Job reference','Quote number or service request','Combine services and goods on one receipt.'],
 ['Retail shop','Counter','Register or branch','Scan an SKU, watch stock and print a narrow receipt.'],
 ['Manufacturing','Batch number','Production lot or work order','Trace a batch across drafts, orders and returns.'],
 ['Wholesale','Purchase order','Buyer PO number','Connect bulk orders to a buyer and export PO references.'],
 ['Bakery','Pickup time','Collection date and time','Save advance orders and find them by collection time.'],
 ['Cloud kitchen','Kitchen ticket','Order channel and ticket number','Separate pickup and delivery tickets at the counter.'],
 ['Product business','Variant','Size, colour or version','Find orders by variant and restock returns.'],
 ['Digital seller','Licence reference','Order reference only, no passwords','Bill one-off downloads without reducing physical stock.'],
 ['Print on demand','Artwork reference','Design ID or print run','Keep the approved design reference on the order.'],
 ['Dropshipping','Supplier reference','Supplier order or tracking number','Match supplier references to orders without opening a storefront.']
]
export const profileFor=name=>industries.find(p=>p[0]===name)||industries[0]
