import { useEffect, useMemo, useRef, useState } from "react";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  ChefHat,
  Clock,
  LayoutGrid,
  Plus,
  Search,
  ShoppingBag,
  ShoppingCart,
  Utensils,
} from "lucide-react";
import { db } from "./firebaseConfig";

const statusSteps = ["pending", "preparing", "ready", "completed"];

const fallbackMenu = [
  {
    id: "m1",
    name: "Signature Avocado Toast",
    price: 1250,
    category: "Breakfast",
    description: "Sourdough, lemon ricotta, cherry tomatoes, micro greens.",
    image:
      "https://images.unsplash.com/photo-1482049016688-2d3e1b311543?auto=format&fit=crop&w=800&q=80",
  },
  {
    id: "m2",
    name: "Seared Salmon Bowl",
    price: 2950,
    category: "Mains",
    description: "Miso glaze, jasmine rice, seasonal greens.",
    image:
      "https://images.unsplash.com/photo-1546069901-eacef0df6022?auto=format&fit=crop&w=800&q=80",
  },
  {
    id: "m3",
    name: "Matcha Cloud Latte",
    price: 950,
    category: "Beverages",
    description: "Oat milk, ceremonial matcha, vanilla cold foam.",
    image:
      "https://images.unsplash.com/photo-1544148103-0773bf10d330?auto=format&fit=crop&w=800&q=80",
  },
];

const formatLKR = (value) =>
  new Intl.NumberFormat("en-LK", {
    style: "currency",
    currency: "LKR",
    maximumFractionDigits: 0,
  }).format(value || 0);

const playDing = () => {
  const audioContext = new (window.AudioContext || window.webkitAudioContext)();
  const oscillator = audioContext.createOscillator();
  const gainNode = audioContext.createGain();
  oscillator.type = "triangle";
  oscillator.frequency.setValueAtTime(880, audioContext.currentTime);
  gainNode.gain.setValueAtTime(0.001, audioContext.currentTime);
  gainNode.gain.exponentialRampToValueAtTime(
    0.2,
    audioContext.currentTime + 0.02
  );
  gainNode.gain.exponentialRampToValueAtTime(
    0.001,
    audioContext.currentTime + 0.6
  );
  oscillator.connect(gainNode);
  gainNode.connect(audioContext.destination);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + 0.7);
};

const useElapsedTime = (timestamp) => {
  const [elapsed, setElapsed] = useState("00:00");

  useEffect(() => {
    const updateElapsed = () => {
      if (!timestamp) {
        setElapsed("00:00");
        return;
      }
      const start = timestamp.toDate();
      const diff = Math.max(0, Date.now() - start.getTime());
      const minutes = Math.floor(diff / 60000);
      const seconds = Math.floor((diff % 60000) / 1000);
      setElapsed(
        `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
      );
    };

    updateElapsed();
    const interval = setInterval(updateElapsed, 1000);
    return () => clearInterval(interval);
  }, [timestamp]);

  return elapsed;
};

const Button = ({ children, className = "", ...props }) => (
  <button
    className={`inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-all active:scale-95 ${className}`}
    {...props}
  >
    {children}
  </button>
);

const PageShell = ({ children }) => (
  <div className="min-h-screen bg-slate-50">
    <nav className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 md:px-6">
        <Link to="/" className="flex items-center gap-2 text-lg font-semibold">
          <span className="rounded-full bg-brand-100 p-2 text-brand-700">
            <Utensils size={18} />
          </span>
          Zeiro
        </Link>
        <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
          <Link className="hover:text-slate-900" to="/">
            Customer
          </Link>
          <Link className="hover:text-slate-900" to="/kitchen">
            Kitchen
          </Link>
          <Link className="hover:text-slate-900" to="/admin">
            Admin
          </Link>
        </div>
      </div>
    </nav>
    {children}
  </div>
);

const CustomerMenu = () => {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [cart, setCart] = useState([]);
  const [showCheckout, setShowCheckout] = useState(false);
  const [tableNumber, setTableNumber] = useState("");
  const [orderId, setOrderId] = useState("");
  const [orderStatus, setOrderStatus] = useState("pending");
  const [placingOrder, setPlacingOrder] = useState(false);
  const statusRef = useRef(null);

  useEffect(() => {
    const q = query(collection(db, "products"), orderBy("category"));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs.map((docItem) => ({
          id: docItem.id,
          ...docItem.data(),
        }));
        setProducts(items.length ? items : fallbackMenu);
        setLoading(false);
      },
      () => {
        setProducts(fallbackMenu);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!orderId) return undefined;

    const orderDoc = doc(db, "orders", orderId);
    const unsubscribe = onSnapshot(orderDoc, (snapshot) => {
      const data = snapshot.data();
      if (data?.status) {
        setOrderStatus(data.status);
      }
    });

    return () => unsubscribe();
  }, [orderId]);

  useEffect(() => {
    if (statusRef.current) {
      statusRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [orderId]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(products.map((item) => item.category)));
    return ["All", ...unique];
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter((item) => {
      const matchesCategory =
        activeCategory === "All" || item.category === activeCategory;
      const matchesSearch = item.name
        ?.toLowerCase()
        .includes(search.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [products, activeCategory, search]);

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [cart]
  );

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const addToCart = (product) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      return [...prev, { ...product, quantity: 1 }];
    });
  };

  const updateQuantity = (id, delta) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.id === id
            ? { ...item, quantity: Math.max(1, item.quantity + delta) }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const placeOrder = async () => {
    if (!tableNumber.trim() || cart.length === 0) return;
    setPlacingOrder(true);
    const orderPayload = {
      tableNumber: tableNumber.trim(),
      status: "pending",
      subtotal,
      createdAt: serverTimestamp(),
      items: cart.map((item) => ({
        id: item.id,
        name: item.name,
        quantity: item.quantity,
        price: item.price,
      })),
    };

    try {
      const docRef = await addDoc(collection(db, "orders"), orderPayload);
      setOrderId(docRef.id);
      setCart([]);
      setShowCheckout(false);
    } finally {
      setPlacingOrder(false);
    }
  };

  return (
    <PageShell>
      <div className="mx-auto w-full max-w-6xl px-4 py-8 md:px-6">
        <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="space-y-6">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="rounded-3xl bg-white p-6 shadow-glow"
            >
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-brand-700">
                    Welcome to Zeiro
                  </p>
                  <h1 className="text-2xl font-semibold text-slate-900">
                    Explore today&apos;s curated menu
                  </h1>
                </div>
                <div className="hidden items-center gap-2 rounded-full bg-brand-50 px-4 py-2 text-sm font-medium text-brand-700 sm:flex">
                  <ShoppingBag size={16} />
                  {cartCount} items
                </div>
              </div>
              <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search
                    size={18}
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search dishes, drinks, desserts"
                    className="w-full rounded-full border border-slate-200 bg-slate-50 py-3 pl-11 pr-4 text-sm outline-none focus:border-brand-500"
                  />
                </div>
                <Button
                  className="bg-brand-500 text-white shadow-sm"
                  onClick={() => setShowCheckout(true)}
                >
                  <ShoppingCart size={16} />
                  View Cart
                </Button>
              </div>
            </motion.div>

            <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none">
              {categories.map((category) => (
                <button
                  key={category}
                  onClick={() => setActiveCategory(category)}
                  className={`whitespace-nowrap rounded-full border px-4 py-2 text-sm font-medium transition-all active:scale-95 ${
                    activeCategory === category
                      ? "border-brand-500 bg-brand-500 text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:border-brand-100"
                  }`}
                >
                  {category}
                </button>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {loading
                ? Array.from({ length: 4 }).map((_, index) => (
                    <div
                      key={`skeleton-${index}`}
                      className="rounded-3xl border border-slate-100 bg-white p-4"
                    >
                      <div className="skeleton mb-4 h-32 w-full" />
                      <div className="skeleton mb-2 h-4 w-2/3" />
                      <div className="skeleton h-3 w-1/2" />
                    </div>
                  ))
                : filteredProducts.map((product) => (
                    <motion.div
                      key={product.id}
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex flex-col rounded-3xl border border-slate-100 bg-white p-4 shadow-sm"
                    >
                      <img
                        src={product.image}
                        alt={product.name}
                        className="h-36 w-full rounded-2xl object-cover"
                      />
                      <div className="mt-4 flex flex-1 flex-col justify-between">
                        <div>
                          <h3 className="text-base font-semibold text-slate-900">
                            {product.name}
                          </h3>
                          <p className="mt-1 text-sm text-slate-500">
                            {product.description}
                          </p>
                        </div>
                        <div className="mt-4 flex items-center justify-between">
                          <span className="text-sm font-semibold text-brand-700">
                            {formatLKR(product.price)}
                          </span>
                          <Button
                            className="bg-slate-900 text-white"
                            onClick={() => addToCart(product)}
                          >
                            Add
                          </Button>
                        </div>
                      </div>
                    </motion.div>
                  ))}
            </div>
          </div>

          <div className="space-y-6">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.1 }}
              className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <h2 className="text-lg font-semibold text-slate-900">Your cart</h2>
              {cart.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">
                  Add items to your cart to place an order.
                </p>
              ) : (
                <div className="mt-4 space-y-4">
                  {cart.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {item.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatLKR(item.price)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => updateQuantity(item.id, -1)}
                          className="h-7 w-7 rounded-full border border-slate-200 text-slate-500"
                        >
                          -
                        </button>
                        <span className="text-sm font-semibold">
                          {item.quantity}
                        </span>
                        <button
                          onClick={() => updateQuantity(item.id, 1)}
                          className="h-7 w-7 rounded-full border border-slate-200 text-slate-500"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  ))}
                  <div className="flex items-center justify-between border-t border-slate-100 pt-4 text-sm font-semibold">
                    <span>Subtotal</span>
                    <span>{formatLKR(subtotal)}</span>
                  </div>
                  <Button
                    className="w-full bg-brand-500 text-white"
                    onClick={() => setShowCheckout(true)}
                  >
                    Checkout
                  </Button>
                </div>
              )}
            </motion.div>

            {orderId && (
              <motion.div
                ref={statusRef}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-3xl border border-brand-100 bg-white p-6 shadow-sm"
              >
                <div className="flex items-center gap-3">
                  <span className="rounded-full bg-brand-50 p-2 text-brand-700">
                    <Clock size={16} />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      Live Status
                    </p>
                    <p className="text-xs text-slate-500">
                      Order ID #{orderId.slice(0, 6)}
                    </p>
                  </div>
                </div>
                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    {statusSteps.map((step) => (
                      <span key={step} className="capitalize">
                        {step}
                      </span>
                    ))}
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-brand-500 transition-all"
                      style={{
                        width: `${
                          ((statusSteps.indexOf(orderStatus) + 1) /
                            statusSteps.length) *
                          100
                        }%`,
                      }}
                    />
                  </div>
                  <p className="mt-3 text-sm font-medium text-brand-700 capitalize">
                    {orderStatus}
                  </p>
                </div>
              </motion.div>
            )}
          </div>
        </div>
      </div>

      {cart.length > 0 && (
        <div className="fixed bottom-4 left-1/2 z-30 w-[calc(100%-2rem)] -translate-x-1/2 rounded-2xl bg-slate-900 px-4 py-3 text-white shadow-xl sm:hidden">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-300">Items</p>
              <p className="text-sm font-semibold">{cartCount}</p>
            </div>
            <div>
              <p className="text-xs text-slate-300">Subtotal</p>
              <p className="text-sm font-semibold">{formatLKR(subtotal)}</p>
            </div>
            <Button
              className="bg-white text-slate-900"
              onClick={() => setShowCheckout(true)}
            >
              View cart
            </Button>
          </div>
        </div>
      )}

      {showCheckout && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 p-4 sm:items-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full max-w-lg rounded-3xl bg-white p-6"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">
                Review order
              </h3>
              <button
                onClick={() => setShowCheckout(false)}
                className="text-sm text-slate-500"
              >
                Close
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {cart.map((item) => (
                <div key={item.id} className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {item.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {item.quantity} x {formatLKR(item.price)}
                    </p>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">
                    {formatLKR(item.price * item.quantity)}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <label className="text-xs font-semibold text-slate-500">
                Table Number
              </label>
              <input
                value={tableNumber}
                onChange={(event) => setTableNumber(event.target.value)}
                placeholder="Enter your table number"
                className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500"
              />
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
              <span className="text-sm font-semibold">Total</span>
              <span className="text-sm font-semibold">
                {formatLKR(subtotal)}
              </span>
            </div>
            <Button
              className={`mt-4 w-full ${
                tableNumber.trim() && cart.length
                  ? "bg-brand-500 text-white"
                  : "bg-slate-200 text-slate-400"
              }`}
              disabled={!tableNumber.trim() || cart.length === 0 || placingOrder}
              onClick={placeOrder}
            >
              {placingOrder ? "Placing Order..." : "Place Order"}
            </Button>
          </motion.div>
        </div>
      )}
    </PageShell>
  );
};

const KitchenDashboard = () => {
  const [orders, setOrders] = useState([]);
  const seenOrders = useRef(new Set());

  useEffect(() => {
    const q = query(
      collection(db, "orders"),
      where("status", "in", ["pending", "preparing", "ready"]),
      orderBy("createdAt", "asc")
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const incoming = snapshot.docs.map((docItem) => ({
        id: docItem.id,
        ...docItem.data(),
      }));

      const newOrder = incoming.find((order) => !seenOrders.current.has(order.id));
      if (newOrder) {
        playDing();
      }
      incoming.forEach((order) => seenOrders.current.add(order.id));
      setOrders(incoming);
    });

    return () => unsubscribe();
  }, []);

  const updateStatus = async (orderId, status) => {
    await updateDoc(doc(db, "orders", orderId), { status });
  };

  return (
    <PageShell>
      <div className="mx-auto w-full max-w-6xl px-4 py-8 md:px-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold text-brand-700">Kitchen</p>
            <h1 className="text-2xl font-semibold">Live Orders</h1>
          </div>
          <div className="hidden items-center gap-2 rounded-full bg-brand-50 px-4 py-2 text-sm font-medium text-brand-700 sm:flex">
            <ChefHat size={16} />
            {orders.length} active
          </div>
        </div>

        {orders.length === 0 ? (
          <div className="mt-10 rounded-3xl border border-dashed border-slate-200 bg-white p-10 text-center text-slate-500">
            No active orders. New orders will appear here instantly.
          </div>
        ) : (
          <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {orders.map((order) => (
              <KitchenOrderCard
                key={order.id}
                order={order}
                onUpdateStatus={updateStatus}
              />
            ))}
          </div>
        )}
      </div>
    </PageShell>
  );
};

const KitchenOrderCard = ({ order, onUpdateStatus }) => {
  const elapsed = useElapsedTime(order.createdAt);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold text-slate-500">Table</p>
          <p className="text-lg font-semibold text-slate-900">
            #{order.tableNumber}
          </p>
        </div>
        <div className="rounded-full bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600">
          {elapsed}
        </div>
      </div>
      <div className="mt-4 space-y-3">
        {order.items?.map((item) => (
          <label
            key={`${order.id}-${item.id}`}
            className="flex items-start gap-2 text-sm text-slate-600"
          >
            <input type="checkbox" className="mt-1" />
            <span>
              {item.quantity}x {item.name}
            </span>
          </label>
        ))}
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button
          className={`border ${
            order.status === "preparing"
              ? "border-brand-500 bg-brand-500 text-white"
              : "border-slate-200 text-slate-600"
          }`}
          onClick={() => onUpdateStatus(order.id, "preparing")}
        >
          Accept
        </Button>
        <Button
          className={`border ${
            order.status === "ready"
              ? "border-brand-500 bg-brand-500 text-white"
              : "border-slate-200 text-slate-600"
          }`}
          onClick={() => onUpdateStatus(order.id, "ready")}
        >
          Ready to Serve
        </Button>
        <Button
          className="border border-slate-200 text-slate-600"
          onClick={() => onUpdateStatus(order.id, "completed")}
        >
          Done
        </Button>
      </div>
    </motion.div>
  );
};

const AdminPanel = () => {
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [formData, setFormData] = useState({
    name: "",
    price: "",
    category: "",
    description: "",
    image: "",
  });
  const [editProduct, setEditProduct] = useState(null);

  useEffect(() => {
    const productQuery = query(collection(db, "products"), orderBy("name"));
    const unsubscribeProducts = onSnapshot(productQuery, (snapshot) => {
      const data = snapshot.docs.map((docItem) => ({
        id: docItem.id,
        ...docItem.data(),
      }));
      setProducts(data);
      setLoadingProducts(false);
    });

    const orderQuery = query(
      collection(db, "orders"),
      where("status", "==", "completed"),
      orderBy("createdAt", "desc")
    );
    const unsubscribeOrders = onSnapshot(orderQuery, (snapshot) => {
      const data = snapshot.docs.map((docItem) => ({
        id: docItem.id,
        ...docItem.data(),
      }));
      setOrders(data);
    });

    return () => {
      unsubscribeProducts();
      unsubscribeOrders();
    };
  }, []);

  const today = new Date();
  const todayRevenue = orders
    .filter((order) => {
      const createdAt = order.createdAt?.toDate();
      return (
        createdAt &&
        createdAt.toDateString() === today.toDateString() &&
        order.subtotal
      );
    })
    .reduce((sum, order) => sum + order.subtotal, 0);

  const handleFormChange = (event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleAddProduct = async (event) => {
    event.preventDefault();
    if (!formData.name || !formData.price || !formData.category) return;

    await addDoc(collection(db, "products"), {
      name: formData.name,
      price: Number(formData.price),
      category: formData.category,
      description: formData.description,
      image: formData.image || fallbackMenu[0].image,
    });
    setFormData({ name: "", price: "", category: "", description: "", image: "" });
  };

  const handleDelete = async (id) => {
    await deleteDoc(doc(db, "products", id));
  };

  const handleEditSave = async () => {
    if (!editProduct) return;
    await updateDoc(doc(db, "products", editProduct.id), {
      name: editProduct.name,
      price: Number(editProduct.price),
      category: editProduct.category,
      description: editProduct.description,
      image: editProduct.image,
    });
    setEditProduct(null);
  };

  return (
    <PageShell>
      <div className="mx-auto w-full max-w-6xl px-4 py-8 md:px-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold text-brand-700">Admin</p>
            <h1 className="text-2xl font-semibold">Restaurant Dashboard</h1>
          </div>
          <div className="hidden items-center gap-2 rounded-full bg-brand-50 px-4 py-2 text-sm font-medium text-brand-700 sm:flex">
            <LayoutGrid size={16} />
            Operations
          </div>
        </div>

        <div className="mt-8 grid gap-4 md:grid-cols-2">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <p className="text-xs font-semibold text-slate-500">
              Today&apos;s Revenue
            </p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">
              {formatLKR(todayRevenue)}
            </p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <p className="text-xs font-semibold text-slate-500">
              Orders Processed
            </p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">
              {orders.length}
            </p>
          </motion.div>
        </div>

        <div className="mt-10 grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">
                Inventory Management
              </h2>
              <span className="text-xs text-slate-500">
                {products.length} items
              </span>
            </div>
            <div className="mt-4 space-y-3">
              {loadingProducts
                ? Array.from({ length: 4 }).map((_, index) => (
                    <div
                      key={`inventory-skeleton-${index}`}
                      className="flex items-center justify-between rounded-2xl border border-slate-100 p-3"
                    >
                      <div className="skeleton h-4 w-1/2" />
                      <div className="skeleton h-8 w-24" />
                    </div>
                  ))
                : products.map((product) => (
                    <div
                      key={product.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 p-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {product.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {product.category} · {formatLKR(product.price)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          className="border border-slate-200 text-slate-600"
                          onClick={() => setEditProduct({ ...product })}
                        >
                          Edit
                        </Button>
                        <Button
                          className="border border-slate-200 text-rose-500"
                          onClick={() => handleDelete(product.id)}
                        >
                          Delete
                        </Button>
                      </div>
                    </div>
                  ))}
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">
                Add New Product
              </h2>
              <Plus size={16} className="text-brand-700" />
            </div>
            <form className="mt-4 space-y-3" onSubmit={handleAddProduct}>
              <input
                name="name"
                value={formData.name}
                onChange={handleFormChange}
                placeholder="Product name"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                name="price"
                value={formData.price}
                onChange={handleFormChange}
                placeholder="Price (LKR)"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                name="category"
                value={formData.category}
                onChange={handleFormChange}
                placeholder="Category"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <textarea
                name="description"
                value={formData.description}
                onChange={handleFormChange}
                placeholder="Description"
                rows={3}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                name="image"
                value={formData.image}
                onChange={handleFormChange}
                placeholder="Image URL (or Firebase Storage URL)"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <Button className="w-full bg-brand-500 text-white" type="submit">
                Add Product
              </Button>
            </form>
          </div>
        </div>

        <div className="mt-10 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Order Log</h2>
          <div className="mt-4 max-h-80 space-y-3 overflow-y-auto pr-2">
            {orders.length === 0 ? (
              <p className="text-sm text-slate-500">No completed orders yet.</p>
            ) : (
              orders.map((order) => (
                <div
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-100 p-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      Table #{order.tableNumber}
                    </p>
                    <p className="text-xs text-slate-500">
                      {order.createdAt?.toDate().toLocaleString()}
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-brand-700">
                    {formatLKR(order.subtotal)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {editProduct && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full max-w-lg rounded-3xl bg-white p-6"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">Edit product</h3>
              <button
                onClick={() => setEditProduct(null)}
                className="text-sm text-slate-500"
              >
                Close
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <input
                value={editProduct.name}
                onChange={(event) =>
                  setEditProduct((prev) => ({
                    ...prev,
                    name: event.target.value,
                  }))
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                value={editProduct.price}
                onChange={(event) =>
                  setEditProduct((prev) => ({
                    ...prev,
                    price: event.target.value,
                  }))
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                value={editProduct.category}
                onChange={(event) =>
                  setEditProduct((prev) => ({
                    ...prev,
                    category: event.target.value,
                  }))
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <textarea
                rows={3}
                value={editProduct.description}
                onChange={(event) =>
                  setEditProduct((prev) => ({
                    ...prev,
                    description: event.target.value,
                  }))
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                value={editProduct.image}
                onChange={(event) =>
                  setEditProduct((prev) => ({
                    ...prev,
                    image: event.target.value,
                  }))
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <Button className="w-full bg-brand-500 text-white" onClick={handleEditSave}>
                Save Changes
              </Button>
            </div>
          </motion.div>
        </div>
      )}
    </PageShell>
  );
};

const App = () => (
  <BrowserRouter>
    <Routes>
      <Route path="/" element={<CustomerMenu />} />
      <Route path="/kitchen" element={<KitchenDashboard />} />
      <Route path="/admin" element={<AdminPanel />} />
    </Routes>
  </BrowserRouter>
);

export default App;
