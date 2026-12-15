"use client"

import * as React from "react"

import { NavMain } from "@/components/nav-main"
import { useAuth } from "@/hooks/use-auth"
import { usePermissions } from "@/hooks/use-permissions"
import type { ModuleKey } from "@/types/permissions.types"
import { NavUser } from "@/components/nav-user"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import { LayoutDashboardIcon, UsersIcon, BanknoteIcon, TrendingDownIcon, SparklesIcon, Settings2Icon, CommandIcon, ArmchairIcon, ShieldCheckIcon } from "lucide-react"

const data = {

  navMain: [
    {
      title: "Dashboard",
      url: "dashboard",
      icon: <LayoutDashboardIcon />,
    },
    {
      title: "Participantes",
      url: "students",
      icon: <UsersIcon />,
    },
    {
      title: "Pagos",
      url: "payments",
      icon: <BanknoteIcon />,
    },
    {
      title: "Mesas",
      url: "mesas",
      icon: <ArmchairIcon />,
      badge: "Nuevo",
    },
    {
      title: "Egresos",
      url: "expenses",
      icon: <TrendingDownIcon />,
    },
    {
      title: "Actividades",
      url: "activities",
      icon: <SparklesIcon />,
    },
    {
      title: "Cuota final",
      url: "settings",
      icon: <Settings2Icon />,
    },
  ],
}
export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { session, profile } = useAuth()
  const { can, isOwner } = usePermissions()
  const items = [
    ...data.navMain.filter((item) => can(item.url as ModuleKey, "ver")),
    ...(isOwner ? [{ title: "Permisos", url: "permissions", icon: <ShieldCheckIcon /> }] : []),
  ]

  const userData = {
    name: profile?.nombre_completo || "Usuario",
    email: session?.user?.email || "Cargando...",
    avatar: profile?.avatar_url || "",
  }

  return (
    <Sidebar variant="inset" collapsible="icon" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              className="data-[slot=sidebar-menu-button]:p-1.5!"
            >
              <CommandIcon className="size-5!" />
              <span className="text-base font-semibold">Promoción Sistemas</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={items} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={userData} />
      </SidebarFooter>
    </Sidebar>
  )
}
