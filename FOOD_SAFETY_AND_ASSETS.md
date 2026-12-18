# Food safety and photo provenance

## Food-storage evidence

The official FoodKeeper resource says it helps people understand food/beverage storage to maximize freshness and quality. It was developed by USDA FSIS with Cornell University and the Food Marketing Institute. FoodKeeper guidance is shown as a storage/quality reference, not as proof that an individual item is safe. [1]

The Data.gov record identifies FSIS as publisher and lists its English JSON export as public data under CC0 1.0. The export identifies itself as `FMA-Data-v128.xlsx`; its Version sheet says v128 was modified on 2018-09-06. FoodGuard keeps the original product-reference export at `database/reference/foodkeeper.json` and labels its age in the estimate explanation. It uses populated storage fields whose timeframe can be tied to purchase/opening; an empty or non-numeric entry such as “When Ripe” is not converted into an invented number. [6] [7]

USDA FSIS explains that most open dates on food products indicate quality; they generally are not safety dates, with infant formula a notable exception. FoodGuard keeps the manufacturer's label date separate from its own estimated date and never moves the manufacturer's use-by date later. FSIS also warns that mishandling before or after a date can permit pathogens to grow, and visible color changes do not reliably indicate spoilage in meat or poultry. [2]

USDA FSIS states that bacteria grow most rapidly between 40°F and 140°F, and recommends keeping cold food at or below 40°F. It advises refrigerating leftovers within two hours (one hour when ambient temperature is over 90°F); refrigerated leftovers generally keep 3–4 days. These are food-handling references, not a guarantee of safety for an item with unknown handling history. [3] [4]

The UI and API state that photographs and freshness scores cannot establish microbial contamination or determine food safety. Visual cues are displayed only as limited observations and do not override storage history, package directions or manufacturer dates.

## Food photography

The selected images are real food photographs surfaced by image-search results and identified as Unsplash results. Unsplash's official license permits free commercial and noncommercial use without mandatory attribution, though attribution is appreciated. It prohibits selling unmodified images and compiling them to build a competing image-search service. These few product photos are used in a food inventory/product UI, not a search service. [5]

| Project asset | Food | Search result/source | Downloaded search asset |
| --- | --- | --- | --- |
| `frontend/public/images/food/milk.jpg` | Milk carton | “Milk Carton Pictures,” Unsplash | `k8yMf5vG4rP0.jpg` |
| `frontend/public/images/food/bread.jpg` | Bread loaf | “Loaf Of Bread Pictures,” Unsplash | `8uLKgBem6oxW.jpg` |
| `frontend/public/images/food/apples.jpg` | Red apples | “Red Apples Pictures,” Unsplash | `co3qZLv4jFNb.jpg` |
| `frontend/public/images/food/tomatoes.jpg` | Red tomatoes | “Fresh red tomato on a light surface with window shadow,” Unsplash | `BmIhuTL9OLWP.jpg` |

The images were resized/re-encoded without adding or inventing content. Each demo item uses its own matched image. User-added inventory records use that user's actual photo; the application does not silently reuse an unrelated stock picture.

## References

[1]: https://www.foodsafety.gov/keep-food-safe/foodkeeper-app "FoodKeeper App"
[2]: https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/food-safety-basics/food-product-dating "Food Product Dating"
[3]: https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/food-safety-basics/danger-zone-40f-140f "Danger Zone 40°F–140°F"
[4]: https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/food-safety-basics/leftovers-and-food-safety "Leftovers and Food Safety"
[5]: https://unsplash.com/license "Unsplash License"
[6]: https://catalog.data.gov/dataset/fsis-foodkeeper-data "FSIS - FoodKeeper Data"
[7]: https://www.fsis.usda.gov/shared/data/EN/foodkeeper.json "FoodKeeper Data JSON"
