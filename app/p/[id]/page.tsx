import { PlantScreen } from '@/components/PlantScreen';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <PlantScreen id={(await params).id} />;
}
