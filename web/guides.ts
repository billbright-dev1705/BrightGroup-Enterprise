export const guides = [
  {
    slug:'shopify-pos-alternative-india',
    topic:'Buying guide',
    title:'A Shopify POS alternative for Indian retail shops',
    description:'Compare Bright Billing and Shopify POS around one ordinary sale. Check your stock, receipt, online store needs and six-month cost before switching.',
    intro:'A customer brings two notebooks to the till, asks for a discount and pays by UPI. Which parts of that sale do you need your software to handle? That question is a useful starting point for choosing a point of sale.',
    sections:[
      ['Start with where you sell','If you take orders online and need the same catalogue, orders and stock across your website and shop, look closely at Shopify POS. Its connection to an online store can save you from reconciling two sets of numbers at the end of the day.',
      'If most customers walk in, try Bright Billing at the counter. Search by name or SKU, change the quantity, apply a discount and record how the customer paid. You can do that without building an online storefront.'],
      ['Run the same sale in both demos','Use two ₹90 notebooks and one ₹120 tote. A ₹30 discount brings the ₹300 basket to ₹270 before any additional charges. Ask a second staff member to change the quantity, undo the change and find the final total. Watch where they hesitate.',
      'Now ask for a receipt and look up the order. Bright Billing makes non-GST receipts. If a GST tax invoice, an ecommerce checkout or a particular payment integration is essential, verify that requirement before changing systems.'],
      ['Price the whole counter','Bright Billing Plus costs ₹399 for one month. Six monthly payments would total ₹2,394. The six-month option costs ₹1,794 upfront, a saving of ₹600. Try it for seven days before committing.',
      'For each option, include the plan, extra locations, compatible equipment and any payment processing costs in your comparison. Keep your existing records accessible while you test a small sample of products.']
    ],
    checklist:['List the channels where orders arrive.','Check the receipt format your shop needs.','Ring up the same basket in each demo.','Compare six months of plan and equipment costs.']
  },
  {
    slug:'inventory-management-small-shops',
    topic:'Inventory',
    title:'How to set up inventory management for a small shop',
    description:'Give each size and colour its own SKU, count opening stock and use a simple end-of-day check to spot stock differences.',
    intro:'Your screen says five pairs are left, but the customer needs a black size 8 and all five boxes are actually brown size 9. An accurate total can still give you the wrong answer.',
    sections:[
      ['Count what customers actually buy','Start with one shelf. Give every sellable variation its own stock keeping unit, or SKU. A black size 8 sandal might be SAN-BLK-08. Use SAN-BRN-09 for the brown size 9. Put the size and colour in the product name too, so staff can find it even when a label is missing.',
      'Avoid putting the selling price into the SKU. A price change should leave the product history intact.'],
      ['Set a starting count','Pick a quiet time and count the shelf and the back room together. Keep damaged stock apart. Enter the name, SKU, selling price and available quantity for each product. If you track cost, enter the purchase price separately.',
      'Check that a search for the code and a search for the name both bring up the same item before you move to the next shelf.'],
      ['Follow one item through the day','Suppose you open with 12 pairs, receive 6, sell 4 and take back 1 pair in sellable condition. You should close with 15. If you count 14, check for a sale recorded against the wrong size, a damaged return or a delivery entered before it arrived.',
      'Count your busiest shelf every evening for a week. Record the reason for each difference before adjusting the balance. A recurring size mismatch is a sign to change the labels.']
    ],
    checklist:['Assign a unique SKU to each variant.','Separate damaged stock from items for sale.','Verify the starting count and price.','Reconcile sales, receipts and sellable returns.']
  },
  {
    slug:'pos-billing-software-first-sale',
    topic:'Point of sale',
    title:'Your first sale with POS billing software',
    description:'Practise a retail checkout from barcode search to a non-GST receipt. Try a fixed discount, check the UPI payment and reconcile the order.',
    intro:'A quick checkout begins before the first customer walks in. Give a new cashier a short practice order with one change of mind, one discount and a request for a receipt.',
    sections:[
      ['Find the item two ways','Open the Bright Billing demo and pick an item by name. In your own catalogue, try searching for the SKU as well. A keyboard-style barcode scanner can enter a matching code in the search field. Make sure the code finds just the item you intended.',
      'Raise the quantity to three, then bring it back to two. Look at the line total before adding anything else.'],
      ['Read the discount back','Two ₹250 shirts come to ₹500. A fixed ₹50 discount and a 10% discount give the same result on that basket. Add another ₹100 item and they differ. The fixed amount leaves ₹550, while 10% leaves ₹540, before additional charges.',
      'Confirm whether the offer applies to the basket or an individual item. Check the subtotal, discount and any charges before taking payment.'],
      ['Finish the sale once','For a real UPI payment, confirm the credit in your own payment app or bank records. Selecting UPI on a bill only records the payment method. If the payment is still pending, wait for confirmation.',
      'Complete the sale and print the non-GST receipt or save a PDF. If the printer runs out of paper, look up the original transaction before trying again. Recording a second sale would distort the stock count.']
    ],
    checklist:['Find the correct product and quantity.','Confirm the discount and total.','Check payment independently.','Find the completed order and check the receipt.']
  },
  {
    slug:'repair-service-ticket-tracking',
    topic:'Bright Desk',
    title:'How to track repair tickets from first call to pickup',
    description:'Run a printer repair through Bright Desk. Capture the fault, assign a technician, write a handover note and check the fix before closing.',
    intro:'“Is my printer ready?” is easy to answer when the ticket says who tested it, what happened and what comes next. Here is a repair you can practise in the Bright Desk demo.',
    sections:[
      ['Describe the fault in the customer’s words','Use a short subject such as “Printer feeds two sheets from tray 1”. Add when the fault occurs and whether the customer can still print. A busy dispatch desk with no spare printer may need attention sooner than a single tray issue with a working alternative.',
      'Use fictional details in the demo. Keep passwords and payment information out of the ticket.'],
      ['Give the next action an owner','Assign a technician and put the ticket number on the job sheet. When work begins, update the status. If the repair is waiting on a part, write down the part, who ordered it and when to check again.',
      'A useful handover note reads “Tray 2 passed ten pages. Tray 1 still feeds twice. Nila will test a replacement roller at 3 pm.” The next shift can act on that without another phone call.'],
      ['Test the original fault','Repeat the customer’s exact job on tray 1. Record the page count and result. If the fault is gone, mark the work resolved and record the agreed handover. Close the ticket once your team’s pickup checks are complete.',
      'At the end of the day, filter the queue for unfinished tickets. Each should have a named owner and a next step.']
    ],
    checklist:['Record the fault and impact.','Assign a technician and share the reference.','Note the next action and time.','Retest the fault and confirm handover.']
  }
] as const
export type Guide = typeof guides[number]
export const guidePath = (guide:Guide) => '/blog/'+guide.slug
