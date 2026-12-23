import React, { useContext } from 'react';
import Header from './components/Header';
import HomePage from './components/HomePage';
import PracticePage from './components/PracticePage';
import { AppContext, AppProvider } from './context/AppContext';
import DashboardPage from './components/DashboardPage';
import HistoryPage from './components/HistoryPage';
import { ProfilePage } from './components/ProfilePage';
import { Alert } from './components/ui/Alert';
import { PracticeSetupModal } from './components/PracticeSetupModal';
import { AuthProvider } from './context/AuthContext';
import { BottomNav } from './components/ui/BottomNav';

const AppContent: React.FC = () => {
  const context = useContext(AppContext);

  if (!context) {
    throw new Error('AppContext not found. Make sure AppContent is a child of AppProvider.');
  }
  const { page, navigateTo, sessionResetKey, isSetupModalOpen, closeSetupModal, handleStartFromSetup } = context;

  const isPractice = page === 'practice';

  const renderPage = () => {
    switch (page) {
      case 'practice':
        return <PracticePage key={sessionResetKey} />;
      case 'dashboard':
        return <DashboardPage />;
      case 'history':
        return <HistoryPage />;
      case 'profile':
        return <ProfilePage />;
      case 'home':
      default:
        return <HomePage onStartPractice={() => navigateTo('practice')} />;
    }
  };

  return (
    <div
      className={`min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)] font-sans flex flex-col ${
        isPractice ? 'md:h-dvh md:overflow-hidden' : ''
      }`}
    >
      <Alert />
      <Header />
      <main
        className={`flex-1 w-full pt-14 ${
          isPractice
            ? 'flex flex-col min-h-0 pb-[calc(60px+env(safe-area-inset-bottom))] md:pb-0'
            : 'pb-[calc(72px+env(safe-area-inset-bottom))] md:pb-8'
        }`}
      >
        {renderPage()}
      </main>
      <BottomNav currentPage={page} onNavigate={navigateTo} />
      <PracticeSetupModal
        isOpen={isSetupModalOpen}
        onClose={closeSetupModal}
        onStart={handleStartFromSetup}
      />
    </div>
  );
};

const App: React.FC = () => {
  return (
    <AuthProvider>
      <AppProvider>
        <AppContent />
      </AppProvider>
    </AuthProvider>
  );
};

export default App;
