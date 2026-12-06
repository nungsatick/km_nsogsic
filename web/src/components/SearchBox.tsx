import React from 'react'
import { Icon } from './Icon'

export const SearchBox = ({ q = '', children }: { q?: string; children?: React.ReactNode }) => (
  <form role="search" action="/search" className="searchbox">
    <label htmlFor="q" className="sr">ค้นหาความรู้</label>
    <input id="q" name="q" type="search" defaultValue={q} maxLength={100} placeholder="เช่น นำเข้าชุดข้อมูลสู่ gdcatalog" />
    <button className="button"><Icon name="search" size={18} />ค้นหา</button>
    {children}
  </form>
)
