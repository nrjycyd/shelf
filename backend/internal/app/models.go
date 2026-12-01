package app

type Category struct {
	ID        string `json:"id"`
	ParentID  string `json:"parentId"`
	Name      string `json:"name"`
	Icon      string `json:"icon"`
	IconType  string `json:"iconType"`
	IconValue string `json:"iconValue"`
	SortOrder int    `json:"sortOrder"`
	Enabled   bool   `json:"enabled"`
	Version   int    `json:"version"`
}
type Site struct {
	IconType    string `json:"iconType"`
	IconValue   string `json:"iconValue"`
	ID          string `json:"id"`
	Name        string `json:"name"`
	Description string `json:"description"`
	URL         string `json:"url"`
	CategoryID  string `json:"categoryId"`
	Color       string `json:"color"`
	Symbol      string `json:"symbol"`
	Icon        string `json:"icon"`
	Tag         string `json:"tag"`
	SortOrder   int    `json:"sortOrder"`
	Status      string `json:"status"`
	Version     int    `json:"version"`
}
type Settings struct {
	Name        string         `json:"name"`
	Description string         `json:"description"`
	Footer      string         `json:"footer"`
	Logo        string         `json:"logo"`
	Widgets     *HeaderWidgets `json:"widgets,omitempty"`
	Version     int            `json:"version"`
}
type Catalog struct {
	Categories []Category `json:"categories"`
	Sites      []Site     `json:"sites"`
	Settings   Settings   `json:"settings"`
}
type Problem struct {
	Status  int
	Message string
	Field   string
}

func (p *Problem) Error() string      { return p.Message }
func bad(message, field string) error { return &Problem{400, message, field} }
func conflict(message string) error   { return &Problem{409, message, ""} }
