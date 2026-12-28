'use client';
import { useEffect } from 'react';
import { seasons } from '../lib/seasons';

let started = false; // React runs effects twice in development; the app must only start once.

export default function Tailgate() {
  useEffect(() => {
    if (started) return;
    started = true;
    (async () => {
      const [{ startTailgate }, leaflet] = await Promise.all([
        import('../lib/tailgate'),
        import('leaflet').catch(() => null), // without it the logs still work, only the map is missing
      ]);
      startTailgate({
        L: leaflet && (leaflet.default ?? leaflet),
        seasons,
        config: {
          url: process.env.NEXT_PUBLIC_SUPABASE_URL,
          key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
          vapid: process.env.NEXT_PUBLIC_VAPID_KEY, // public key for phone notifications; without it they stay off
        },
      });
    })();
  }, []);

  // This shell renders once. lib/tailgate.js fills it in and keeps it up to date.
  return (
    <>
      <header>
        <b id="crewName">Tailgate</b>
        <span id="net" role="status"></span>
      </header>
      <div id="demo" hidden>Demo with sample data, saved on this device only. Add the two Supabase settings to connect your crew.</div>
      <div id="bar" role="status" hidden><span id="barText"></span><button id="stop">Stop</button></div>
      <main>
        <section id="s-home"></section>
        <section id="s-map" hidden>
          <div id="mapbox">
            <div id="map"></div>
            <div id="mapsearch"><input id="mq" type="search" placeholder="Search an address or town" autoComplete="off" enterKeyHint="search" /><div id="mqs" className="sug" hidden></div></div>
            <button id="mapPick" type="button" aria-label="Which map"></button>
            <div id="mapbtns" className="leaflet-control">
              <button id="locate" aria-label="Find me" title="Find me"></button>
              <button id="addPin" aria-label="Add pin" title="Add pin"></button>
              <button id="drawBtn" aria-label="Draw and measure" title="Draw and measure"></button>
              <button id="pinFilter" aria-label="Filter pins" title="Filter pins"></button>
            </div>
            <div id="maptools">
              <button id="share" className="go">Share my location</button>
            </div>
            <div id="mapinfo">
              <button id="infoBtn" type="button" aria-label="About positions on this map" title="About positions on this map" aria-expanded="false" aria-controls="infoPop"></button>
              <div id="infoPop" role="note" hidden>Positions can be old or off by a long way. Never use them to judge a safe shot, and don&apos;t count on this in an emergency.</div>
            </div>
            <div id="shootKey" hidden></div>
            <div id="drawbar" hidden></div>
            <div id="place" role="status" hidden><span>Tap the map where the pin goes. Drag to move the map.</span><button id="placeNo">Cancel</button></div>
          </div>
        </section>
        <section id="s-hunt" hidden></section>
        <section id="s-fish" hidden></section>
        <section id="s-camp" hidden></section>
        <section id="s-trip" hidden></section>
        <section id="s-settings" hidden></section>
        <section id="s-remind" hidden></section>
        <section id="s-loadout" hidden></section>
      </main>
      <nav id="nav"></nav>
      <dialog id="dlg"></dialog>
      <div id="gate" hidden></div>
      <div id="toast" role="alert" hidden></div>
    </>
  );
}
