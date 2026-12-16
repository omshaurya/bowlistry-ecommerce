import mongoose from "mongoose";
const { Schema } = mongoose;
const oid = Schema.Types.ObjectId;
const opts = { timestamps: true, versionKey: false };
const address = new Schema(
  {
    name: String,
    phone: String,
    line1: String,
    line2: String,
    city: String,
    state: String,
    area: String,
    pin: String,
  },
  { _id: true },
);
const user = new Schema(
  {
    username: { type: String, sparse: true, unique: true },
    cart: [{ _id: false, product: oid, quantity: Number }],
    merges: [String],
    email: { type: String, unique: true, required: true },
    name: String,
    password: { type: String, select: false },
    verified: { type: Boolean, default: false },
    role: { type: String, enum: ["customer", "admin"], default: "customer" },
    googleSub: { type: String, sparse: true, unique: true },
    appleSub: { type: String, sparse: true, unique: true },
    failed: { type: Number, default: 0, select: false },
    lockedUntil: { type: Date, select: false },
    addresses: [address],
    wishlist: [{ type: oid, ref: "Product" }],
  },
  opts,
);
const refresh = new Schema(
  {
    hash: { type: String, unique: true },
    user: { type: oid, index: true },
    family: { type: String, index: true },
    used: { type: Boolean, default: false },
    revoked: { type: Boolean, default: false },
    expires: { type: Date, index: { expireAfterSeconds: 0 } },
  },
  opts,
);
const token = new Schema(
  {
    hash: { type: String, unique: true },
    user: oid,
    purpose: String,
    expires: { type: Date, index: { expireAfterSeconds: 0 } },
  },
  opts,
);
const oauth = new Schema(
  {
    hash: { type: String, unique: true },
    browserHash: String,
    provider: String,
    verifier: String,
    nonce: String,
    expires: { type: Date, index: { expireAfterSeconds: 0 } },
  },
  opts,
);
export const Category = mongoose.model(
  "Category",
  new Schema(
    {
      name: { type: String, unique: true },
      slug: { type: String, unique: true },
      image: String,
      active: Boolean,
      position: Number,
    },
    opts,
  ),
);
export async function published(session = null) {
  const names = await Category.find({ active: true })
    .session(session)
    .distinct("name");
  return { active: true, category: { $in: names } };
}
const product = new Schema(
  {
    position: Number,
    categoryPosition: Number,
    held: { type: Number, default: 0 },
    slug: { type: String, unique: true },
    name: String,
    category: String,
    description: String,
    images: [String],
    durability: [String],
    material: String,
    warranty: String,
    lifespan: String,
    price: { type: Number, min: 0 },
    mrp: { type: Number, min: 0 },
    stock: { type: Number, min: 0 },
    active: { type: Boolean, default: true },
    gstRate: Number,
    featured: Boolean,
  },
  opts,
);
product.index({ name: "text", description: "text", category: "text" });
const order = new Schema(
  {
    reserved: Boolean,
    testMode: Boolean,
    user: { type: oid, index: true },
    items: [
      {
        product: oid,
        name: String,
        price: Number,
        quantity: Number,
        gstRate: Number,
      },
    ],
    address,
    subtotal: Number,
    discount: Number,
    gst: Number,
    shipping: Number,
    codFee: Number,
    total: Number,
    coupon: String,
    method: { type: String, enum: ["online", "cod"] },
    status: {
      type: String,
      enum: [
        "creating",
        "pending",
        "confirmed",
        "shipped",
        "delivered",
        "cancelled",
        "payment_review",
      ],
      default: "creating",
      index: true,
    },
    paymentStatus: { type: String, default: "pending" },
    razorpayOrderId: { type: String, sparse: true, unique: true },
    razorpayPaymentId: { type: String, sparse: true, unique: true },
    tracking: String,
    reservationExpires: Date,
    stockRestored: { type: Boolean, default: false },
    idempotencyKey: String,
  },
  opts,
);
order.index({ user: 1, idempotencyKey: 1 }, { unique: true });
const coupon = new Schema(
  {
    code: { type: String, unique: true },
    percent: Number,
    maxDiscount: Number,
    minSubtotal: Number,
    expires: Date,
    active: Boolean,
    // 0 = unlimited. Counted over orders that are not cancelled.
    maxUses: { type: Number, default: 0 },
    perUser: { type: Number, default: 1 },
  },
  opts,
);
order.index({ coupon: 1, status: 1 });
const mail = new Schema(
  {
    key: { type: String, unique: true },
    to: String,
    template: String,
    data: Schema.Types.Mixed,
    status: { type: String, default: "queued" },
    attempts: { type: Number, default: 0 },
    nextRun: { type: Date, default: Date.now, index: true },
    leaseUntil: Date,
    errorCode: String,
  },
  opts,
);
const event = new Schema(
  { id: { type: String, unique: true }, type: String },
  opts,
);
const audit = new Schema({ actor: oid, action: String, target: String }, opts);
const codProof = new Schema(
  {
    user: oid,
    hash: String,
    expires: { type: Date, index: { expireAfterSeconds: 0 } },
    verified: { type: Boolean, default: false },
    attempts: { type: Number, default: 0 },
  },
  opts,
);
codProof.index({ user: 1 }, { unique: true });
const codCounter = new Schema(
  { user: { type: oid, unique: true }, count: { type: Number, default: 0 } },
  opts,
);
// The store has exactly one owner: the database refuses a second admin account.
user.index(
  { role: 1 },
  { unique: true, partialFilterExpression: { role: "admin" }, name: "single_owner" },
);
export const User = mongoose.model("User", user),
  Refresh = mongoose.model("Refresh", refresh),
  Token = mongoose.model("Token", token),
  OAuth = mongoose.model("OAuth", oauth),
  Product = mongoose.model("Product", product),
  Order = mongoose.model("Order", order),
  Coupon = mongoose.model("Coupon", coupon),
  Mail = mongoose.model("Mail", mail),
  Event = mongoose.model("Event", event),
  Audit = mongoose.model("Audit", audit),
  CodProof = mongoose.model("CodProof", codProof),
  CodCounter = mongoose.model("CodCounter", codCounter);
export { mongoose };

// Admin uploads on hosts without a persistent disk (Vercel). Path matches the /products/... URL.
export const ProductImage = mongoose.model(
  "ProductImage",
  new Schema(
    {
      path: { type: String, unique: true, required: true },
      type: { type: String, default: "image/webp" },
      data: { type: Buffer, required: true },
    },
    { timestamps: true, versionKey: false },
  ),
);
export const Inquiry = mongoose.model(
  "Inquiry",
  new Schema({ email: String, message: String }, { timestamps: true }),
);

// Simulations never enter fulfilment, sales, stock or payment queries.
export const DemoOrder = mongoose.model("DemoOrder", order.clone());
