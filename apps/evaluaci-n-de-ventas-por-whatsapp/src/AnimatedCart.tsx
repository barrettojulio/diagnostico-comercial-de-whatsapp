import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ShoppingCart } from 'lucide-react';

export default function AnimatedCart() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setCount((c) => (c >= 9 ? 1 : c + 1)), 1300);
    return () => clearInterval(id);
  }, []);

  return (
    <motion.div
      className="relative inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/30"
      initial={{ scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 260, damping: 14 }}
    >
      {/* Producto que cae dentro del carrito */}
      <AnimatePresence>
        <motion.span
          key={`drop-${count}`}
          className="absolute left-1/2 top-0 h-2 w-2 -translate-x-1/2 rounded-sm bg-primary-foreground"
          initial={{ y: -14, opacity: 0 }}
          animate={{ y: 10, opacity: [0, 1, 0] }}
          transition={{ duration: 0.5, ease: 'easeIn' }}
        />
      </AnimatePresence>
      <motion.div key={`cart-${count}`} animate={{ y: [0, 2, 0], rotate: [0, -6, 0] }} transition={{ duration: 0.35, delay: 0.4 }}>
        <ShoppingCart className="h-6 w-6" />
      </motion.div>
      {/* Contador de productos */}
      {count > 0 && (
        <motion.span
          key={`badge-${count}`}
          className="absolute -right-3 -top-3 flex h-8 min-w-8 items-center justify-center rounded-full border-2 border-background bg-foreground px-1.5 text-base font-bold text-background"
          initial={{ scale: 0.4 }}
          animate={{ scale: [0.4, 1.25, 1] }}
          transition={{ duration: 0.35, delay: 0.4 }}
        >
          {count}
        </motion.span>
      )}
    </motion.div>
  );
}
