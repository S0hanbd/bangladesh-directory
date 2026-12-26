# Tables and columns

Every table comes as CSV (header row, UTF-8, opens in Excel), JSON (a list of objects), MySQL, PHP and XML. Empty means unknown, not zero.
`id` is stable inside a table; columns ending in `_id` point to the table of that name.

## Places

### divisions

**8 rows.** The 8 divisions with Bangla names, official BBS codes and coordinates.

<details><summary>7 columns</summary>

`id`, `name`, `bn_name`, `url`, `bbs_code`, `lat`, `lon`

</details>

### districts

**64 rows.** The 64 districts with Bangla names, website, BBS code and the position of the district commissioner's office.

<details><summary>8 columns</summary>

`id`, `division_id`, `name`, `bn_name`, `lat`, `lon`, `url`, `bbs_code`

</details>

### upazilas

**497 rows.** Upazilas with Bangla names, website, BBS code and coordinates. Ruhia and Bhulli have no BBS code and no website in the source.

<details><summary>8 columns</summary>

`id`, `district_id`, `name`, `bn_name`, `url`, `bbs_code`, `lat`, `lon`

</details>

### unions

**4,524 rows.** Union parishads with Bangla names, website, BBS code and coordinates. The column `upazilla_id` keeps the spelling of the original table. 24 unions were moved to the upazila they belong to today and 17 entries listed twice were merged. 15 unions that now belong to a city corporation are still listed under their old upazila.

<details><summary>8 columns</summary>

`id`, `upazilla_id`, `name`, `bn_name`, `url`, `bbs_code`, `lat`, `lon`

</details>

### city_corporations

**12 rows.** The 12 city corporations.

<details><summary>9 columns</summary>

`id`, `division_id`, `district_id`, `name`, `bn_name`, `url`, `bbs_code`, `lat`, `lon`

</details>

### postcodes

**1,349 rows.** Post offices with their 4-digit postcode, linked to an upazila or city corporation. `link_method` says how the link was made.

<details><summary>11 columns</summary>

`id`, `division_id`, `district_id`, `upazila_id`, `city_corporation_id`, `thana`, `post_office`, `postcode`, `lat`, `lon`, `link_method`

</details>

## Villages and census figures

### villages

**105,162 rows.** Every village and urban mahalla in the 2022 census, with Bangla names. Positions: `position_source` says where each comes from: `geonames_osm` (GeoNames or OpenStreetMap), `jummania` (jummania/Bangladesh-Geo, CC BY 4.0), or blank. Only one village of a name per union gets a position, and no position is taken from a spelling that is not exact.

<details><summary>14 columns</summary>

`id`, `union_id`, `name`, `bn_name`, `lat`, `lon`, `district_id`, `upazila_id`, `union_or_municipality`, `mauza`, `mauza_bn`, `census_code`, `bn_name_source`, `position_source`

</details>

### village_population

**105,162 rows.** Households, population, sex, age, marital status, household size. Third-gender and male counts are left out: in many villages they point to one person. Villages of five households or fewer have no census figures in any of the three village tables.

<details><summary>50 columns</summary>

`id`, `village_id`, `union_id`, `census_code`, `households`, `households_general`, `households_institutional`, `households_other`, `population`, `female`, `age_0_4`, `age_5_9`, `age_10_14`, `age_15_19`, `age_20_24`, `age_25_29`, `age_30_34`, `age_35_39`, `age_40_44`, `age_45_49`, `age_50_54`, `age_55_59`, `age_60_64`, `age_65_69`, `age_70_74`, `age_75_79`, `age_80_plus`, `male_never_married_pct`, `male_married_pct`, `male_widowed_pct`, `male_divorced_pct`, `male_separated_pct`, `female_10_plus`, `female_never_married_pct`, `female_married_pct`, `female_widowed_pct`, `female_divorced_pct`, `female_separated_pct`, `households_1_person`, `households_2_person`, `households_3_person`, `households_4_person`, `households_5_person`, `households_6_person`, `households_7_person`, `households_8_person`, `households_9_person`, `households_10_person`, `households_over_10_person`, `average_household_size`

</details>

### village_education_work

**105,162 rows.** Literacy, schooling, students, work, sector, youth not in work or study.

<details><summary>73 columns</summary>

`id`, `village_id`, `union_id`, `census_code`, `literacy_5_plus_total`, `literacy_5_plus_male`, `literacy_5_plus_female`, `literacy_7_plus_total`, `literacy_7_plus_male`, `literacy_7_plus_female`, `literacy_15_plus_total`, `literacy_15_plus_male`, `literacy_15_plus_female`, `population_5_plus`, `field_general`, `field_technical`, `field_religious`, `field_other`, `edu_attended_no_class`, `edu_pre_primary`, `edu_class_1`, `edu_class_1_to_5`, `edu_class_6_to_9`, `edu_ssc`, `edu_hsc`, `edu_diploma`, `edu_graduate_or_above`, `edu_non_formal_other`, `students_male`, `students_female`, `students_5_9_male`, `students_5_9_female`, `students_10_14_male`, `students_10_14_female`, `students_15_19_male`, `students_15_19_female`, `students_20_24_male`, `students_20_24_female`, `students_25_29_male`, `students_25_29_female`, `employed_total`, `employed_male`, `employed_female`, `household_work_total`, `household_work_male`, `household_work_female`, `looking_for_work_total`, `looking_for_work_male`, `looking_for_work_female`, `not_working_total`, `not_working_male`, `not_working_female`, `workers_total`, `workers_male`, `workers_female`, `agriculture_total`, `agriculture_male`, `agriculture_female`, `industry_total`, `industry_male`, `industry_female`, `service_total`, `service_male`, `service_female`, `neet_15_24_pct`, `neet_15_19_pct`, `neet_20_24_pct`, `neet_male_15_24_pct`, `neet_male_15_19_pct`, `neet_male_20_24_pct`, `neet_female_15_24_pct`, `neet_female_15_19_pct`, `neet_female_20_24_pct`

</details>

### village_living

**105,162 rows.** Mobile, internet, bank accounts, housing, water, toilets, cooking fuel, electricity.

<details><summary>56 columns</summary>

`id`, `village_id`, `union_id`, `census_code`, `mobile_5_plus_total`, `mobile_5_plus_male`, `mobile_5_plus_female_pct`, `mobile_15_plus_total`, `mobile_15_plus_male`, `mobile_15_plus_female_pct`, `internet_5_plus_total`, `internet_5_plus_male`, `internet_5_plus_female_pct`, `internet_15_plus_total`, `internet_15_plus_male`, `internet_15_plus_female_pct`, `bank_account_total`, `bank_account_male`, `bank_account_female`, `mobile_banking_total`, `mobile_banking_male`, `mobile_banking_female`, `house_pucca_pct`, `house_semi_pucca_pct`, `house_kancha_pct`, `house_jhupri_pct`, `own_dwelling_pct`, `rented_own_elsewhere_pct`, `rented_no_own_pct`, `rent_free_own_elsewhere_pct`, `rent_free_no_own_pct`, `water_tap_pct`, `water_tubewell_pct`, `water_bottled_pct`, `water_well_pct`, `water_surface_pct`, `water_spring_pct`, `water_rain_pct`, `water_other_pct`, `toilet_safe_flush_pct`, `toilet_unsafe_flush_pct`, `toilet_pit_slab_pct`, `toilet_open_pit_pct`, `toilet_hanging_pct`, `toilet_none_pct`, `fuel_straw_pct`, `fuel_wood_pct`, `fuel_charcoal_dung_pct`, `fuel_kerosene_pct`, `fuel_petrol_pct`, `fuel_electricity_pct`, `fuel_supply_gas_pct`, `fuel_lpg_pct`, `fuel_biogas_pct`, `fuel_other_pct`, `electricity_coverage_pct`

</details>

### upazila_religion_ethnicity

**600 rows.** Religion and ethnicity by upazila. Deliberately not given per village: a village-level map of minority households could be used to target them.

<details><summary>14 columns</summary>

`id`, `district_id`, `upazila_id`, `district`, `upazila`, `population`, `muslim`, `hindu`, `christian`, `buddhist`, `other_religion`, `ethnic_total`, `ethnic_male`, `ethnic_female`

</details>

## Directory

### health_facilities

**38,221 rows.** Public and private health facilities. Few phone numbers. A mobile number is shown where the facility published one. Military hospitals are left out.

Sources: gov.bd websites (37,877), www.openstreetmap.org (344).

<details><summary>18 columns</summary>

`id`, `district_id`, `upazila_id`, `union_id`, `type`, `name`, `bn_name`, `district`, `upazila`, `union_name`, `address`, `phone`, `email`, `website`, `code`, `lat`, `lon`, `source_url`

</details>

### education_institutions

**103,397 rows.** Schools, colleges, madrasas, universities. Mobiles omitted. `code` is not unique (DPE codes and EIINs collide). Some coordinates come from OpenStreetMap and LGED without being credited in `source_url`. Many private kindergartens are missing.

Sources: gov.bd websites (102,199), www.openstreetmap.org (1,198).

<details><summary>18 columns</summary>

`id`, `district_id`, `upazila_id`, `union_id`, `type`, `name`, `bn_name`, `district`, `upazila`, `union_name`, `address`, `phone`, `email`, `website`, `code`, `lat`, `lon`, `source_url`

</details>

### government_offices

**25,374 rows.** Civil government offices. Most have no address, phone or e-mail. Most courts are missing. Police, Ansar and military offices are left out.

Sources: gov.bd websites (25,367), barahorispur.bdgovportal.com (1), biprobelghoria.bdgovportal.com (1), chhatni.bdgovportal.com (1), kaphuria.bdgovportal.com (1).

<details><summary>18 columns</summary>

`id`, `district_id`, `upazila_id`, `union_id`, `type`, `name`, `bn_name`, `district`, `upazila`, `union_name`, `address`, `phone`, `email`, `website`, `code`, `lat`, `lon`, `source_url`

</details>

### officials

**72,091 rows.** Office-holders listed on official portals: name, post, office contact. No mobiles, only .gov.bd e-mail. Upazila chairmen and about 530 conflicting union posts are missing. Some holders may be out of date. No police or armed forces personnel.

Sources: gov.bd websites (72,091).

<details><summary>15 columns</summary>

`id`, `district_id`, `upazila_id`, `union_id`, `office_type`, `name`, `bn_name`, `designation`, `office`, `district`, `upazila`, `union_name`, `office_phone`, `email`, `source_url`

</details>

### representatives

**498 rows.** MPs, cabinet, city and municipal heads. Foreign missions, Bogura and most municipalities are missing. Municipal and city heads are appointed administrators; some pages may be old.

Sources: gov.bd websites (498).

<details><summary>15 columns</summary>

`id`, `district_id`, `upazila_id`, `union_id`, `office_type`, `name`, `bn_name`, `designation`, `office`, `district`, `upazila`, `union_name`, `office_phone`, `email`, `source_url`

</details>

### national_bodies

**714 rows.** Ministries, departments, authorities and other national institutions. No district links or national contact numbers.

Sources: gov.bd websites (714).

<details><summary>18 columns</summary>

`id`, `district_id`, `upazila_id`, `union_id`, `type`, `name`, `bn_name`, `district`, `upazila`, `union_name`, `address`, `phone`, `email`, `website`, `code`, `lat`, `lon`, `source_url`

</details>

### police_stations

**952 rows.** Thanas and police outposts. Parts come from a 2020 spreadsheet. Few coordinates; highway and railway police lack districts.

Sources: gov.bd websites (793), objectstorage.ap-dcc-gazipur-1.oraclecloud15.com (118), www.openstreetmap.org (41).

<details><summary>18 columns</summary>

`id`, `district_id`, `upazila_id`, `union_id`, `type`, `name`, `bn_name`, `district`, `upazila`, `union_name`, `address`, `phone`, `email`, `website`, `code`, `lat`, `lon`, `source_url`

</details>

### fire_stations

**540 rows.** Fire service stations. Some names were transcribed by hand.

Sources: objectstorage.ap-dcc-gazipur-1.oraclecloud15.com (540).

<details><summary>18 columns</summary>

`id`, `district_id`, `upazila_id`, `union_id`, `type`, `name`, `bn_name`, `district`, `upazila`, `union_name`, `address`, `phone`, `email`, `website`, `code`, `lat`, `lon`, `source_url`

</details>

### ngos

**50,794 rows.** Registered NGOs, microfinance institutions, social welfare organisations. Mobile numbers are left out: some are a staff member's own. Social welfare names are in Bangla in `name`. Some names still carry typing mistakes of the source.

Sources: gov.bd websites (50,794).

<details><summary>18 columns</summary>

`id`, `district_id`, `upazila_id`, `union_id`, `type`, `name`, `bn_name`, `district`, `upazila`, `union_name`, `address`, `phone`, `email`, `website`, `code`, `lat`, `lon`, `source_url`

</details>

### financial_institutions

**12,262 rows.** Bank head offices and branches, other lenders, insurers. Many branch addresses are missing. Post-merger bank names are not applied.

Sources: dhakabank.com.bd (7,506), www.sonalibank.com.bd (1,209), www.ucb.com.bd (418), rupalibank.com.bd (378).

<details><summary>18 columns</summary>

`id`, `district_id`, `upazila_id`, `union_id`, `type`, `name`, `bn_name`, `district`, `upazila`, `union_name`, `address`, `phone`, `email`, `website`, `code`, `lat`, `lon`, `source_url`

</details>

### public_services

**8,420 rows.** Electricity, water, gas, telecom, post offices, digital centres, helplines. Zone detail is thin for DPDC, BPDB and WASA; digital centres come from portal menus only.

Sources: gov.bd websites (6,509), github.com (1,312), www.openstreetmap.org (569), dwasa.org.bd (22), ctg-wasa.org.bd (8).

<details><summary>18 columns</summary>

`id`, `district_id`, `upazila_id`, `union_id`, `type`, `name`, `bn_name`, `district`, `upazila`, `union_name`, `address`, `phone`, `email`, `website`, `code`, `lat`, `lon`, `source_url`

</details>

### transport

**1,422 rows.** Stations, airports, ports, ferry ghats, bus terminals. Few phone numbers.

Sources: gov.bd websites (57), www.openstreetmap.org (1,255), no address recorded (59), objectstorage.ap-dcc-gazipur-1.oraclecloud15.com (51).

<details><summary>18 columns</summary>

`id`, `district_id`, `upazila_id`, `union_id`, `type`, `name`, `bn_name`, `district`, `upazila`, `union_name`, `address`, `phone`, `email`, `website`, `code`, `lat`, `lon`, `source_url`

</details>

### places

**15,673 rows.** Places of worship, heritage sites, museums, libraries, parks. Coverage of mosques and temples is partial.

Sources: gov.bd websites (561), www.openstreetmap.org (14,592), objectstorage.ap-dcc-gazipur-1.oraclecloud15.com (520).

<details><summary>18 columns</summary>

`id`, `district_id`, `upazila_id`, `union_id`, `type`, `name`, `bn_name`, `district`, `upazila`, `union_name`, `address`, `phone`, `email`, `website`, `code`, `lat`, `lon`, `source_url`

</details>

### points_of_interest

**50,037 rows.** Shops, pharmacies, markets, food, lodging, fuel, industry and other named map points. OpenStreetMap only, so coverage is uneven. Mobile numbers and entries that only name a person or a home are left out.

Sources: www.openstreetmap.org (50,037).

<details><summary>18 columns</summary>

`id`, `district_id`, `upazila_id`, `union_id`, `type`, `name`, `bn_name`, `district`, `upazila`, `union_name`, `address`, `phone`, `email`, `website`, `code`, `lat`, `lon`, `source_url`

</details>

### geographic_features

**4,583 rows.** Rivers, canals, water bodies, forests, islands, bridges. Named features only; one point each.

Sources: www.openstreetmap.org (4,583).

<details><summary>18 columns</summary>

`id`, `district_id`, `upazila_id`, `union_id`, `type`, `name`, `bn_name`, `district`, `upazila`, `union_name`, `address`, `phone`, `email`, `website`, `code`, `lat`, `lon`, `source_url`

</details>

## Location mapping

### contacts_by_location

**384,978 rows.** Every directory row tied to division, district, upazila, union and village, with its source. `match_method`: source = the source said so; coordinates = inside a BBS 2020 union outline; text = read from the name or address (against coordinates, about 7-9% of these are over 1 km off). A pin over 1.5 km outside the stated place was dropped. `nearest_village_id` is only a hint.

Sources: gov.bd websites (297,460), www.openstreetmap.org (72,619), dhakabank.com.bd (7,506), github.com (1,312), objectstorage.ap-dcc-gazipur-1.oraclecloud15.com (1,229).

<details><summary>34 columns</summary>

`id`, `source_table`, `source_id`, `category`, `name`, `bn_name`, `designation`, `office`, `phone`, `email`, `website`, `address`, `lat`, `lon`, `division_id`, `district_id`, `upazila_id`, `union_id`, `village_id`, `division`, `division_bn`, `district`, `district_bn`, `upazila`, `upazila_bn`, `union_name`, `union_bn`, `village`, `village_bn`, `match_level`, `match_method`, `nearest_village_id`, `nearest_village_km`, `source_url`

</details>

## Sources and licences

| Source | Used for | Terms |
| --- | --- | --- |
| [Bangladesh Bureau of Statistics](https://bbs.gov.bd), Census 2022 | villages, population, education, living conditions | government publication, no open licence found |
| Government websites (`*.gov.bd`), regulators and banks | offices, officers, schools, health, police, NGOs, banks | public pages, no open licence found |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | shops, transport, places of worship, rivers, many positions | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/): credit "© OpenStreetMap contributors", share adapted databases alike |
| [nuhil/bangladesh-geocode](https://github.com/nuhil/bangladesh-geocode) (MIT) | Bangla names, websites and the union list of divisions, districts, upazilas, unions and city corporations | [MIT](https://github.com/nuhil/bangladesh-geocode/blob/master/LICENSE) |
| BBS codes and boundaries through [OCHA/HDX](https://data.humdata.org/dataset/cod-ab-bgd) and geoBoundaries | official codes, coordinates, map outlines | [CC BY 3.0 IGO](https://creativecommons.org/licenses/by/3.0/igo/) |
| [jummania/Bangladesh-Geo](https://github.com/jummania/Bangladesh-Geo) by Sharif Uddin Jumman | village positions (`position_source` = `jummania`), taken only where a village of the same name is in the same union | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); credit "Bangladesh Geo by Sharif Uddin Jumman (Jummania), https://geo.jummania.com/" |
| [GeoNames](https://www.geonames.org) | postcodes and some village positions | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Bangla Wikipedia | some Bangla village names | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |

## Loading into MySQL

Import `bangladesh_geo_data.sql` from `bangladesh-geo-data-mysql.zip`; it holds every table. To load single tables, start with their parents: `divisions`, `districts`, `upazilas`, `unions`, `villages`.
Use `--default-character-set=utf8mb4`.

## Large files

The PHP files of the three `village_*` figure tables need about 3 GB of memory and `contacts_by_location.php` more than 4 GB. Use their CSV or SQL files instead.
