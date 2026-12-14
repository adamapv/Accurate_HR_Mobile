// A site tag's link opens here (a phone tapped on the sticker at a site). The tag's id is held and Home takes over: it asks the Worker what the tag is
// and draws its job with the scheduled job's own safety checks and Start. Someone not signed in is sent to sign in by the tabs, and the tag waits.
import { useEffect } from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { siteTagIdFrom } from '@shared/field-core.js';
import { tapSiteTag } from '@/lib/site-tag';

export default function SiteTag() {
  const { id } = useLocalSearchParams<{ id: string }>();
  useEffect(() => { tapSiteTag(siteTagIdFrom(id) as string); }, [id]);
  return <Redirect href="/" />;
}
