export const requiredSchema = {
  type: "object",
  title: "InvoiceExtractionSchema",
  description: "Schema for structured data extraction from an invoice",
  properties: {
    invoice_id: {
      type: "string",
      description: "Invoice number or identifier",
    },
    vendor: {
      type: "string",
      description: "Name of the company issuing the invoice",
    },
    vendor_country: {
      type: "string",
      description: "ISO 3166-1 alpha-2 country code of the vendor",
    },
    vendor_address: {
      type: "object",
      description: "Address of the vendor",
      properties: {
        street: { type: "string", description: "Street name and number" },
        postal_code: { type: "string", description: "Postal or ZIP code" },
        city: { type: "string", description: "City name" },
      },
    },
    recipient: {
      type: "string",
      description: "Name of the company or person being billed",
    },
    recipient_country: {
      type: "string",
      description: "ISO 3166-1 alpha-2 country code of the recipient",
    },
    recipient_address: {
      type: "object",
      description: "Address of the recipient",
      properties: {
        street: { type: "string", description: "Street name and number" },
        postal_code: { type: "string", description: "Postal or ZIP code" },
        city: { type: "string", description: "City name" },
      },
    },
    date: {
      type: "string",
      description: "Invoice issue date in YYYY-MM-DD format",
    },
    due_date: {
      type: "string",
      description: "Payment due date in YYYY-MM-DD format, null if not stated",
    },
    line_items: {
      type: "array",
      description: "Individual billed lines",
      items: {
        type: "object",
        properties: {
          description: { type: "string", description: "Line item description" },
          quantity: { type: "number", description: "Quantity billed" },
          unit_price: {
            type: "string",
            description: "Price per unit as a decimal string, e.g. 793.50",
          },
          vat_rate: {
            type: "string",
            description: "VAT rate in percent as a decimal string, e.g. 0.00",
          },
          amount: {
            type: "string",
            description: "Line total as a decimal string",
          },
        },
      },
    },
    subtotal: {
      type: "string",
      description: "Sum of line amounts before VAT and discount, decimal string",
    },
    vat_rate: {
      type: "string",
      description: "Overall VAT rate in percent as a decimal string",
    },
    vat_amount: {
      type: "string",
      description: "Total VAT amount as a decimal string",
    },
    discount: {
      type: "string",
      description: "Discount label or rate as printed, null if none",
    },
    discount_amount: {
      type: "string",
      description: "Discount amount as a decimal string, 0.00 if none",
    },
    total: {
      type: "string",
      description: "Final amount payable as a decimal string",
    },
    currency: {
      type: "string",
      description: "ISO 4217 currency code, e.g. EUR",
    },
    payment_terms: {
      type: "string",
      description: "Payment terms as stated on the invoice",
    },
    bank_details: {
      type: "string",
      description: "Bank name, IBAN and BIC as printed",
    },
    variants: {
      type: "object",
      description: "Metadata describing how the invoice is presented",
      properties: {
        vat_variant: { type: "string", description: "How VAT is presented" },
        discount_variant: {
          type: "string",
          description: "How the discount is presented",
        },
        number_format: { type: "string", description: "Number formatting style" },
        layout: { type: "string", description: "Layout style" },
        consistency: {
          type: "string",
          description: "Whether the figures are internally consistent",
        },
        edge_case: {
          type: "string",
          description: "Special case flag, e.g. reverse_charge, null if none",
        },
      },
    },
    rendered_subtotal: {
      type: "string",
      description: "Subtotal exactly as rendered on the document",
    },
    rendered_total: {
      type: "string",
      description: "Total exactly as rendered on the document",
    },
    error_note: {
      type: "string",
      description: "Description of any inconsistency found, null if none",
    },
    is_credit_note: {
      type: "boolean",
      description: "True if the document is a credit note rather than an invoice",
    },
  },
  required: [
    "invoice_id",
    "vendor",
    "vendor_country",
    "vendor_address",
    "recipient",
    "recipient_country",
    "recipient_address",
    "date",
    "due_date",
    "line_items",
    "subtotal",
    "vat_rate",
    "vat_amount",
    "discount",
    "discount_amount",
    "total",
    "currency",
    "payment_terms",
    "bank_details",
    "variants",
    "rendered_subtotal",
    "rendered_total",
    "error_note",
    "is_credit_note",
  ],
};
