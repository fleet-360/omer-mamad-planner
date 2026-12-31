import { Sidebar, Header, DemoDock, PREAUTH } from '../screens/Shell.jsx';
import Login from '../screens/Login.jsx';
import Reset from '../screens/Reset.jsx';
import Verify from '../screens/Verify.jsx';
import Signup from '../screens/Signup.jsx';
import Projects from '../screens/Projects.jsx';
import Wizard from '../screens/Wizard.jsx';
import Rooms from '../screens/Rooms.jsx';
import Canvas from '../screens/Canvas.jsx';
import Export from '../screens/Export.jsx';
import Billing from '../screens/Billing.jsx';
import Settings from '../screens/Settings.jsx';
import Tour from '../ui/Tour.jsx';
import { sx } from '../ui/dom.jsx';
import { useSyncExternalStore } from 'react';
import { getTheme, subscribe } from './theme.js';

export default function Layout({ v }) {
  useSyncExternalStore(subscribe, getTheme); // re-render every screen when the theme changes
  const screens = (
    <>
      {v.verify && (v.isLogin || v.isSignup) ? <Verify v={v} /> : null}
      {v.isLogin && !v.verify ? v.resetting ? <Reset v={v} /> : <Login v={v} /> : null}
      {v.isSignup && !v.verify ? <Signup v={v} /> : null}
      {v.isProjects ? <Projects v={v} /> : null}
      {v.isWizard ? <Wizard v={v} /> : null}
      {v.screen === 'rooms' ? <Rooms v={v} /> : null}
      {v.isCanvas ? <Canvas v={v} /> : null}
      {v.isCanvas && v.tour ? <Tour steps={v.tour} onDone={v.endTour} /> : null}
      {v.isExport ? <Export v={v} /> : null}
      {v.isBilling ? <Billing v={v} /> : null}
      {v.isSettings ? <Settings v={v} /> : null}
    </>
  );
  // Login and signup are full-page (no navigation before login); everything else lives in the shell.
  if (PREAUTH.includes(v.screen)) {
    return (
      <div style={sx("min-height:100vh;background:#F4F2ED;display:flex;flex-direction:column")}>
        {screens}
        <DemoDock v={v} />
      </div>
    );
  }
  return (
    <div style={sx("min-height:100vh;background:#F4F2ED;display:flex")}>
      <Sidebar v={v} />
      <div style={sx("flex:1;min-width:0;display:flex;flex-direction:column")}>
        <Header v={v} />
        {screens}
      </div>
      <div role="status" style={sx("position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:90;pointer-events:none")}>
        {v.toast ? <div data-toast style={sx("background:#2F6F4E;color:#fff;padding:10px 20px;font-size:14px;font-weight:500;box-shadow:0 8px 24px rgba(26,26,23,.2)")}>✓ {v.toast}</div> : null}
      </div>
      <DemoDock v={v} />
    </div>
  );
}
