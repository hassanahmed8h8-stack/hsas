



import React, { useState, useMemo, useEffect, useRef } from 'react';
import { AuthProvider } from './contexts/AuthContext';
import { SettingsProvider, useSettings } from './contexts/SettingsContext';
import { AccessibilityProvider, useAccessibility } from './contexts/AccessibilityContext';
import PublicForm from './components/PublicForm';
import OrderLogModal from './components/OrderLogModal';
import CalculatorModal from './components/CalculatorModal';
import useUserLocalStorage from './hooks/useUserLocalStorage';
import type { Order } from './types';
import { OrderStatus } from './types';
import { hexToRgb } from './utils/colorUtils';
import { UserIcon, CalculatorIcon } from './components/icons';
import { sendStatusUpdateNotification, sendExpirationNotification } from './services/telegramService';

interface UserMenuProps {
  onOpenOrderLog: () => void;
  onOpenCalculator: () => void;
}

const UserMenu: React.FC<UserMenuProps> = ({ onOpenOrderLog, onOpenCalculator }) => {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { 
      isScreenReaderEnabled, 
      toggleScreenReader, 
      isColorInverted, 
      toggleColorInvert 
  } = useAccessibility();


  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleOpenOrderLog = () => {
    onOpenOrderLog();
    setIsOpen(false);
  }
  
  const handleOpenCalculator = () => {
    onOpenCalculator();
    setIsOpen(false);
  }

  return (
    <div className="relative" ref={menuRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-12 h-12 flex items-center justify-center rounded-2xl glass hover:bg-white/40 dark:hover:bg-black/40 transition-all duration-200 shadow-lg text-gray-800 dark:text-gray-200"
        aria-label="القائمة"
        aria-haspopup="true"
        aria-expanded={isOpen}
      >
        <UserIcon className="w-6 h-6" />
      </button>

      {isOpen && (
        <div 
          className="absolute left-0 mt-2 w-56 origin-top-left rounded-2xl glass shadow-2xl focus:outline-none animate-scale-in z-50"
          role="menu"
          aria-orientation="vertical"
          aria-labelledby="menu-button"
        >
          <div className="p-2" role="none">
            <div className="px-3 py-1 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase">الطلبات</div>
            <button
              onClick={handleOpenOrderLog}
              className="w-full text-right flex items-center gap-3 px-3 py-2.5 text-sm text-gray-700 dark:text-gray-200 rounded-lg hover:bg-primary-500/20 hover:text-primary-600 dark:hover:text-primary-300 transition-colors"
              role="menuitem"
            >
              <span className="text-xl">📋</span>
              <span>سجل الطلبات</span>
            </button>
            
            <div className="my-2 h-px bg-black/10 dark:bg-white/10" />

            <div className="px-3 py-1 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase">أدوات</div>
            <button
              onClick={handleOpenCalculator}
              className="w-full text-right flex items-center gap-3 px-3 py-2.5 text-sm text-gray-700 dark:text-gray-200 rounded-lg hover:bg-primary-500/20 hover:text-primary-600 dark:hover:text-primary-300 transition-colors"
              role="menuitem"
            >
              <CalculatorIcon className="w-5 h-5" />
              <span>الآلة الحاسبة</span>
            </button>
            
            <div className="my-2 h-px bg-black/10 dark:bg-white/10" />

            <div className="px-3 py-1 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase">ذوي الاحتياجات</div>
            <button
              onClick={toggleScreenReader}
              className="w-full text-right flex items-center justify-between gap-3 px-3 py-2.5 text-sm text-gray-700 dark:text-gray-200 rounded-lg hover:bg-primary-500/20 hover:text-primary-600 dark:hover:text-primary-300 transition-colors"
              role="menuitem"
            >
              <div className="flex items-center gap-3">
                <span className="text-xl">🔊</span>
                <span>نظام المكفوفين</span>
              </div>
              {isScreenReaderEnabled && <span className="text-primary-600 dark:text-primary-400">✅</span>}
            </button>
             <button
              onClick={toggleColorInvert}
              className="w-full text-right flex items-center justify-between gap-3 px-3 py-2.5 text-sm text-gray-700 dark:text-gray-200 rounded-lg hover:bg-primary-500/20 hover:text-primary-600 dark:hover:text-primary-300 transition-colors"
              role="menuitem"
            >
              <div className="flex items-center gap-3">
                <span className="text-xl">👁️</span>
                <span>عمى الألوان</span>
              </div>
              {isColorInverted && <span className="text-primary-600 dark:text-primary-400">✅</span>}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};


const MainApp: React.FC = () => {
    const [isOrderLogOpen, setIsOrderLogOpen] = useState(false);
    const [isCalculatorOpen, setIsCalculatorOpen] = useState(false);
    const [orders, setOrders] = useUserLocalStorage<Order[]>('orders-log', []);
    const { settings } = useSettings();
    const { speak } = useAccessibility();
    
    // Effect to check for expired orders periodically
    useEffect(() => {
        const checkExpirations = async () => {
            if (!settings.telegramToken || !settings.telegramChatId) return;

            const now = new Date();
            const expiredOrders = orders.filter(order => 
                !order.isDeleted &&
                order.status !== OrderStatus.Cancelled &&
                order.expirationDate &&
                !order.isExpirationNotified &&
                new Date(order.expirationDate) <= now
            );

            if (expiredOrders.length > 0) {
                // Update local state first to prevent double sending while async operations finish
                const updatedOrders = orders.map(order => {
                    if (expiredOrders.some(eo => eo.id === order.id)) {
                        return { ...order, isExpirationNotified: true };
                    }
                    return order;
                });
                setOrders(updatedOrders);

                // Send notifications
                for (const order of expiredOrders) {
                    try {
                        await sendExpirationNotification(settings.telegramToken, settings.telegramChatId, order);
                        console.log(`Expiration notification sent for order #${order.id}`);
                    } catch (error) {
                        console.error(`Failed to send expiration notification for order #${order.id}:`, error);
                    }
                }
            }
        };

        // Check immediately on load and then every 60 seconds
        checkExpirations();
        const timer = setInterval(checkExpirations, 60000);

        return () => clearInterval(timer);
    }, [orders, settings, setOrders]);


    const handleAddOrder = (newOrderData: Omit<Order, 'id' | 'date' | 'status'>) => {
        const newOrder: Order = {
            ...newOrderData,
            id: Date.now(),
            date: new Date().toISOString(),
            status: OrderStatus.Pending,
            isExpirationNotified: false, // Initialize flag
        };
        setOrders(prevOrders => [newOrder, ...prevOrders]);
    };

    const handleDeleteOrder = (id: number) => {
        setOrders(prevOrders =>
            prevOrders.map(order =>
                order.id === id ? { ...order, isDeleted: true } : order
            )
        );
    };
    
    const handlePermanentDeleteOrder = (id: number) => {
        setOrders(prevOrders => prevOrders.filter(order => order.id !== id));
    };

    const handleRestoreOrder = (id: number) => {
        setOrders(prevOrders =>
            prevOrders.map(order =>
                order.id === id ? { ...order, isDeleted: false } : order
            )
        );
    };

    const handleUpdateOrderStatus = (id: number, status: OrderStatus) => {
        const orderToUpdate = orders.find(order => order.id === id);

        setOrders(prevOrders => 
            prevOrders.map(order => 
                order.id === id ? { ...order, status } : order
            )
        );

        if (!orderToUpdate) return;

        const problemStatuses: OrderStatus[] = [
            OrderStatus.Cancelled,
            OrderStatus.Replacement,
            OrderStatus.NotReceived,
            OrderStatus.ProductIssue,
            OrderStatus.Damaged
        ];

        if (problemStatuses.includes(status)) {
            if (settings.telegramToken && settings.telegramChatId) {
                sendStatusUpdateNotification(settings.telegramToken, settings.telegramChatId, orderToUpdate, status)
                    .catch(error => {
                        console.error("Failed to send status update notification:", error);
                    });
            }
        }
    };

    return (
        <>
            <PublicForm onOrderAdded={handleAddOrder} />

            <div className="absolute top-6 left-6 z-20 flex items-center gap-3">
                <UserMenu 
                    onOpenOrderLog={() => { setIsOrderLogOpen(true); speak('تم فتح سجل الطلبات'); }}
                    onOpenCalculator={() => { setIsCalculatorOpen(true); speak('تم فتح الآلة الحاسبة'); }}
                />
            </div>
            
            {isCalculatorOpen && <CalculatorModal onClose={() => { setIsCalculatorOpen(false); speak('تم إغلاق الآلة الحاسبة'); }} />}
            
            {isOrderLogOpen && (
                <OrderLogModal
                    orders={orders}
                    onDelete={handleDeleteOrder}
                    onPermanentDelete={handlePermanentDeleteOrder}
                    onRestore={handleRestoreOrder}
                    onUpdateStatus={handleUpdateOrderStatus}
                    onClose={() => setIsOrderLogOpen(false)}
                />
            )}
        </>
    );
}

const AppContent: React.FC = () => {
    const { settings } = useSettings();

    const primaryRgb = useMemo(() => hexToRgb(settings.primaryColor), [settings.primaryColor]);

    const backgroundStyle = useMemo(() => {
        if (!primaryRgb) return {};
        const color = `rgb(${primaryRgb.r}, ${primaryRgb.g}, ${primaryRgb.b})`;
        
        // Strong Black and Red (Primary) Gradient
        return {
            background: `linear-gradient(135deg, #0a0a0a, #1a0000, ${color} 80%, #000000)`,
            backgroundSize: '400% 400%',
            animation: 'gradient-animation 8s ease infinite',
        };
    }, [primaryRgb, settings.theme]);

    const renderBackground = () => {
        if (settings.backgroundType === 'image' && settings.backgroundMediaUrl) {
            return (
                <>
                    <img 
                        src={settings.backgroundMediaUrl} 
                        alt="Background" 
                        className="absolute inset-0 w-full h-full object-cover animate-scale-in" 
                    />
                    {/* Semi-transparent overlay for readability */}
                    <div className="absolute inset-0 bg-slate-50/60 dark:bg-slate-950/60 backdrop-blur-[2px]"></div>
                </>
            );
        }
        if (settings.backgroundType === 'video' && settings.backgroundMediaUrl) {
             return (
                <>
                    <video 
                        src={settings.backgroundMediaUrl} 
                        autoPlay 
                        loop 
                        muted 
                        playsInline 
                        className="absolute inset-0 w-full h-full object-cover animate-scale-in" 
                    />
                     {/* Semi-transparent overlay for readability */}
                     <div className="absolute inset-0 bg-slate-50/60 dark:bg-slate-950/60 backdrop-blur-[2px]"></div>
                </>
            );
        }
        
        // Default Gradient with Glowing Blobs
        return (
            <>
                <div className="absolute inset-0 transition-all duration-500" style={backgroundStyle}></div>
                
                {/* Glowing Red Circles / Orbs */}
                <div className="absolute inset-0 overflow-hidden pointer-events-none">
                    {/* Top Left Blob */}
                    <div className="absolute top-0 -left-4 w-72 h-72 bg-primary-500 rounded-full mix-blend-screen filter blur-[80px] opacity-40 animate-blob"></div>
                    
                    {/* Top Right Blob */}
                    <div className="absolute top-0 -right-4 w-72 h-72 bg-purple-500 rounded-full mix-blend-screen filter blur-[80px] opacity-40 animate-blob animation-delay-2000"></div>
                    
                    {/* Bottom Center Blob */}
                    <div className="absolute -bottom-8 left-20 w-96 h-96 bg-red-600 rounded-full mix-blend-screen filter blur-[100px] opacity-40 animate-blob animation-delay-4000"></div>
                    
                    {/* Center Floating Light */}
                    <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-primary-400 rounded-full mix-blend-screen filter blur-[90px] opacity-20 animate-pulse"></div>
                </div>
            </>
        );
    };
    
    return (
        <main className="min-h-screen flex items-center justify-center p-4 font-sans antialiased relative transition-colors duration-300 z-0 overflow-hidden">
            <div className="fixed inset-0 -z-10 h-full w-full bg-slate-50 dark:bg-slate-950 transition-colors duration-300">
                 {renderBackground()}
            </div>
            <MainApp />
        </main>
    );
};

const App: React.FC = () => (
    <AuthProvider>
        <SettingsProvider>
          <AccessibilityProvider>
            <AppContent />
          </AccessibilityProvider>
        </SettingsProvider>
    </AuthProvider>
);

export default App;